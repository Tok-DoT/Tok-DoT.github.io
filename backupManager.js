
(function () {
    "use strict";

    // ==========================================
    // Smash!!!! データ引継ぎ設定
    // ==========================================

    const BACKUP_FORMAT = "smash-backup";
    const BACKUP_VERSION = 2;
    const LEGACY_BACKUP_VERSION = 1;
    const QR_PREFIX = "SMASHBACKUP2:";
    const LEGACY_QR_PREFIX = "SMASHBACKUP1:";

    // 旧バージョンの引継ぎ対象
    const LEGACY_BACKUP_KEYS = [
        "savedTournaments",
        "savedTeams",
        "teamAColor",
        "teamBColor",
        "scoreLastColorA",
        "scoreLastColorB",
        "courtColor",
        "outColor",
        "favorites3bars"
    ];

    // 新バージョンの引継ぎ対象
    const BACKUP_KEYS = [
        ...LEGACY_BACKUP_KEYS,
        "teamListUsageCounts"
    ];

    // JSON配列として保存されているキー
    const ARRAY_KEYS = [
        "savedTournaments",
        "savedTeams",
        "favorites3bars"
    ];

    // favorites3bars の各要素に必要な項目
    const FAVORITE_COLOR_KEYS = [
        "team_scroll_bgA",
        "team_scroll_bgB",
        "scoreA_color",
        "scoreB_color",
        "court",
        "out"
    ];

    // ==========================================
    // 管理対象キーの判定
    // ==========================================

    function isManagedKey(key) {
        return BACKUP_KEYS.includes(key);
    }

    // ==========================================
    // localStorageから引継ぎ対象データを取得
    // ==========================================

    function collectData() {
        const data = {};

        BACKUP_KEYS.forEach(function (key) {
            const value = localStorage.getItem(key);

            if (value !== null) {
                data[key] = value;
            }
        });

        return data;
    }

    // ==========================================
    // バックアップデータの作成
    // ==========================================

    function createBackup() {
        try {
            const backup = {
                format: BACKUP_FORMAT,
                version: BACKUP_VERSION,
                createdAt: new Date().toISOString(),
                data: collectData()
            };

            const json = JSON.stringify(backup);
            const bytes = new TextEncoder().encode(json);

            if (
                !window.fflate ||
                typeof window.fflate.gzipSync !== "function"
            ) {
                throw new Error(
                    "圧縮ライブラリ fflate が読み込まれていません。"
                );
            }

            const compressed = window.fflate.gzipSync(bytes);

            let binary = "";

            compressed.forEach(function (byte) {
                binary += String.fromCharCode(byte);
            });

            const base64 = btoa(binary);

            return {
                success: true,
                data: QR_PREFIX + base64,
                json,
                createdAt: backup.createdAt
            };

        } catch (error) {
            console.error("バックアップ作成エラー:", error);

            return {
                success: false,
                message:
                    error.message ||
                    "バックアップの作成に失敗しました。"
            };
        }
    }

    // ==========================================
    // バックアップ情報の取得
    // ==========================================

    function getBackupInfo(backup) {
        if (
            !backup ||
            typeof backup !== "object" ||
            !backup.data
        ) {
            return null;
        }

        return {
            createdAt: backup.createdAt,
            version: backup.version,
            keys: Object.keys(backup.data)
        };
    }



    // ==========================================
    // バックアップデータの検証
    // ==========================================

    function validateBackup(backup) {
        try {
            if (
                !backup ||
                typeof backup !== "object" ||
                Array.isArray(backup)
            ) {
                throw new Error(
                    "バックアップデータの形式が正しくありません。"
                );
            }

            if (backup.format !== BACKUP_FORMAT) {
                throw new Error(
                    "Smash!!!!用のバックアップ形式ではありません。"
                );
            }

            if (
                backup.version !== LEGACY_BACKUP_VERSION &&
                backup.version !== BACKUP_VERSION
            ) {
                throw new Error(
                    "対応していないバックアップバージョンです。"
                );
            }

            const allowedKeys = backup.version === LEGACY_BACKUP_VERSION
                ? LEGACY_BACKUP_KEYS
                : BACKUP_KEYS;

            if (
                typeof backup.createdAt !== "string" ||
                Number.isNaN(Date.parse(backup.createdAt))
            ) {
                throw new Error(
                    "バックアップ日時が正しくありません。"
                );
            }

            if (
                !backup.data ||
                typeof backup.data !== "object" ||
                Array.isArray(backup.data)
            ) {
                throw new Error(
                    "バックアップデータの構造が正しくありません。"
                );
            }

            const keys = Object.keys(backup.data);

            if (keys.length > allowedKeys.length) {
                throw new Error(
                    "バックアップのデータ件数が多すぎます。"
                );
            }

            // バージョンごとの許可キー以外が含まれていないか確認
            keys.forEach(function (key) {
                if (!allowedKeys.includes(key)) {
                    throw new Error(
                        "バックアップに対象外のキーが含まれています: " + key
                    );
                }

                if (typeof backup.data[key] !== "string") {
                    throw new Error(
                        "保存データの形式が正しくありません: " + key
                    );
                }
            });

            // JSON配列データを検証
            ARRAY_KEYS.forEach(function (key) {
                if (
                    !Object.prototype.hasOwnProperty.call(
                        backup.data,
                        key
                    )
                ) {
                    return;
                }

                let parsed;

                try {
                    parsed = JSON.parse(backup.data[key]);
                } catch (error) {
                    throw new Error(
                        "JSONデータが破損しています: " + key
                    );
                }

                if (!Array.isArray(parsed)) {
                    throw new Error(
                        key + " は配列データである必要があります。"
                    );
                }

                // カラーお気に入りの構造を確認
                if (key === "favorites3bars") {
                    if (parsed.length > 5) {
                        throw new Error(
                            "カラーお気に入りは5件以内である必要があります。"
                        );
                    }

                    parsed.forEach(function (item, index) {
                        // 空き枠は検証対象外
                        if (
                            item === null ||
                            item === undefined
                        ) {
                            return;
                        }

                        if (
                            typeof item !== "object" ||
                            Array.isArray(item)
                        ) {
                            throw new Error(
                                "カラーお気に入りの " +
                                (index + 1) +
                                " 件目が正しくありません。"
                            );
                        }

                        FAVORITE_COLOR_KEYS.forEach(function (colorKey) {
                            if (
                                typeof item[colorKey] !== "string"
                            ) {
                                throw new Error(
                                    "カラーお気に入りの " +
                                    (index + 1) +
                                    " 件目に不正な色データがあります。"
                                );
                            }
                        });
                    });
                }
            });

            if (
                Object.prototype.hasOwnProperty.call(
                    backup.data,
                    "teamListUsageCounts"
                )
            ) {
                let usageCounts;

                try {
                    usageCounts = JSON.parse(backup.data.teamListUsageCounts);
                } catch (error) {
                    throw new Error(
                        "チーム・ペア/選手リストの利用回数データを読み取れません。"
                    );
                }

                if (
                    !usageCounts ||
                    typeof usageCounts !== "object" ||
                    Array.isArray(usageCounts)
                ) {
                    throw new Error(
                        "チーム・ペア/選手リストの利用回数データが正しくありません。"
                    );
                }

                Object.keys(usageCounts).forEach(function (key) {
                    if (
                        !Number.isInteger(usageCounts[key]) ||
                        usageCounts[key] < 0
                    ) {
                        throw new Error(
                            "チーム・ペア/選手リストの利用回数データが正しくありません。"
                        );
                    }
                });
            }

            // 色設定データの型を確認
            [
                "teamAColor",
                "teamBColor",
                "scoreLastColorA",
                "scoreLastColorB",
                "courtColor",
                "outColor"
            ].forEach(function (key) {
                if (
                    Object.prototype.hasOwnProperty.call(
                        backup.data,
                        key
                    ) &&
                    typeof backup.data[key] !== "string"
                ) {
                    throw new Error(
                        "保存データの形式が正しくありません: " + key
                    );
                }
            });

            return {
                valid: true,
                message: "バックアップデータは正常です。"
            };

        } catch (error) {
            return {
                valid: false,
                message:
                    error.message ||
                    "バックアップデータの検証に失敗しました。"
            };
        }
    }


    // ==========================================
    // 現在の引継ぎ対象データを退避
    // ==========================================

    function backupCurrentData() {
        const snapshot = {};

        BACKUP_KEYS.forEach(function (key) {
            snapshot[key] = localStorage.getItem(key);
        });

        return snapshot;
    }

    // ==========================================
    // 引継ぎ対象データをすべて削除
    // ==========================================

    function clearManagedData() {
        BACKUP_KEYS.forEach(function (key) {
            localStorage.removeItem(key);
        });
    }

    // ==========================================
    // 退避しておいたデータに戻す
    // ==========================================

    function restorePreviousData(snapshot) {
        BACKUP_KEYS.forEach(function (key) {
            const value = snapshot[key];

            if (value === null) {
                localStorage.removeItem(key);
            } else {
                localStorage.setItem(key, value);
            }
        });
    }

    // ==========================================
    // 復元後のデータが正しく保存されたか確認
    // ==========================================

    function verifyRestoredData(backupData) {
        for (const key of BACKUP_KEYS) {
            const expected =
                Object.prototype.hasOwnProperty.call(
                    backupData,
                    key
                )
                    ? backupData[key]
                    : null;

            const actual = localStorage.getItem(key);

            if (actual !== expected) {
                return false;
            }
        }

        return true;
    }

    // ==========================================
    // バックアップデータの復元
    // 既存データとの統合ではなく置き換え
    // ==========================================

    function restoreBackup(backup) {
        const validation = validateBackup(backup);

        if (!validation.valid) {
            return {
                success: false,
                message: validation.message,
                rollback: false

            };
        }

        let snapshot;

        try {
            // 現在のデータを退避
            snapshot = backupCurrentData();

            // 引継ぎ対象をすべて削除
            clearManagedData();

            // バックアップに存在するデータだけを書き込む
            Object.keys(backup.data).forEach(function (key) {
                if (!isManagedKey(key)) {
                    throw new Error(
                        "不正な復元キーです: " + key
                    );
                }

                localStorage.setItem(key, backup.data[key]);
            });

            // 書き込み結果を確認
            if (!verifyRestoredData(backup.data)) {
                throw new Error(
                    "復元後のデータ確認に失敗しました。"
                );
            }

            return {
                success: true,
                message: "データ引継ぎが完了しました。",
                rollback: false
            };

        } catch (error) {
            console.error("データ復元エラー:", error);

            let rollbackSuccess = false;

            if (snapshot) {
                try {
                    restorePreviousData(snapshot);

                    rollbackSuccess = BACKUP_KEYS.every(function (key) {
                        return (
                            localStorage.getItem(key) === snapshot[key]
                        );
                    });

                } catch (rollbackError) {
                    console.error(
                        "ロールバックエラー:",
                        rollbackError
                    );

                    rollbackSuccess = false;
                }
            }

            return {
                success: false,
                message:
                    error.message ||
                    "データ引継ぎに失敗しました。",
                rollback: rollbackSuccess
            };
        }
    }

    // ==========================================
    // QRコード文字列からバックアップデータを復元
    // ==========================================

    function decodeBackup(qrData) {
        try {
            const qrPrefix = typeof qrData === "string"
                ? [QR_PREFIX, LEGACY_QR_PREFIX].find(function (prefix) {
                    return qrData.startsWith(prefix);
                })
                : null;

            if (!qrPrefix) {
                throw new Error(
                    "Smash!!!!用のバックアップQRではありません。"
                );
            }

            if (
                !window.fflate ||
                typeof window.fflate.gunzipSync !== "function"
            ) {
                throw new Error(
                    "圧縮ライブラリ fflate が読み込まれていません。"
                );
            }

            const base64 = qrData.substring(qrPrefix.length);
            const binary = atob(base64);
            const compressed = new Uint8Array(binary.length);

            for (let i = 0; i < binary.length; i++) {
                compressed[i] = binary.charCodeAt(i);
            }

            const decompressed =
                window.fflate.gunzipSync(compressed);

            const json = new TextDecoder().decode(decompressed);
            const backup = JSON.parse(json);

            const validation = validateBackup(backup);

            if (!validation.valid) {
                throw new Error(validation.message);
            }

            return {
                success: true,
                backup: backup
            };

        } catch (error) {
            console.error("QRコード解析エラー:", error);

            return {
                success: false,
                message:
                    error.message ||
                    "QRコードを読み取れませんでした。"
            };
        }
    }


    // ==========================================
    // BackupManager 公開設定
    // ==========================================

    window.BackupManager = {
        createBackup: createBackup,
        getBackupInfo: getBackupInfo,
        validateBackup: validateBackup,
        restoreBackup: restoreBackup,
        decodeBackup: decodeBackup,

        getManagedKeys: function () {
            return BACKUP_KEYS.slice();
        }
    };

    // ==========================================
    // データ引継ぎ画面の操作
    // ==========================================

    let pendingRevivalBackup = null;

    function openRevivalModal() {
        const modal = document.getElementById("revivalModal");

        if (modal) {
            modal.style.display = "flex";
        }
    }

    function closeRevivalModal() {
        const modal = document.getElementById("revivalModal");

        if (modal) {
            modal.style.display = "none";
        }

        clearRevivalQr();
    }

    // ==========================================
    // QRコード表示のクリア
    // ==========================================

    function clearRevivalQr() {
        cancelRead();
        pages = [];
        pageIndex = 0;
        ui("Create").textContent = "QRコードを作成";
        ui("QrArea").style.display = "none";
        ui("QrCanvas").removeAttribute("src");
    }

    // ==========================================

    // 独自メッセージモーダル
    // ブラウザ標準の alert / confirm は使用しない
    // ==========================================

    let revivalDialogElement = null;

    function closeRevivalDialog(callback) {
        if (revivalDialogElement) {
            revivalDialogElement.remove();
            revivalDialogElement = null;
        }

        if (typeof callback === "function") {
            callback();
        }
    }

    function showRevivalDialog(message, options) {
        options = options || {};

        // 既に表示中のダイアログがあれば閉じる
        if (revivalDialogElement) {
            revivalDialogElement.remove();
            revivalDialogElement = null;
        }

        const isConfirm = options.showCancel === true;

        const overlay = document.createElement("div");
        overlay.setAttribute("role", "presentation");

        Object.assign(overlay.style, {
            position: "fixed",
            inset: "0",
            zIndex: "20000",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
            boxSizing: "border-box",
            background: "rgba(0, 0, 0, 0.58)"
        });

        const dialog = document.createElement("div");
        dialog.setAttribute("role", "dialog");
        dialog.setAttribute("aria-modal", "true");
        dialog.setAttribute("aria-labelledby", "smashRevivalDialogTitle");

        Object.assign(dialog.style, {
            width: "100%",
            maxWidth: "420px",
            maxHeight: "calc(100vh - 40px)",
            overflowY: "auto",
            boxSizing: "border-box",
            padding: "24px 22px 20px",
            borderRadius: "16px",
            background: "#ffffff",
            color: "#222222",
            boxShadow: "0 8px 32px rgba(0, 0, 0, 0.30)",
            fontFamily: "inherit"
        });

        const title = document.createElement("div");
        title.id = "smashRevivalDialogTitle";
        title.textContent = options.title || (isConfirm ? "データ引継ぎの確認" : "データ引継ぎ");

        Object.assign(title.style, {
            marginBottom: "16px",
            fontSize: "19px",
            fontWeight: "700",
            lineHeight: "1.4",
            textAlign: "center"
        });

        const messageElement = document.createElement("div");
        messageElement.textContent = String(message || "");
        Object.assign(messageElement.style, {
            marginBottom: "24px",
            fontSize: "15px",
            lineHeight: "1.75",
            whiteSpace: "pre-wrap",
            overflowWrap: "anywhere",
            textAlign: "left"
        });

        const buttons = document.createElement("div");
        Object.assign(buttons.style, {
            display: "flex",
            justifyContent: isConfirm ? "center" : "center",
            gap: "10px"
        });

        function styleButton(button, primary) {
            Object.assign(button.style, {
                minWidth: isConfirm ? "112px" : "140px",
                minHeight: "44px",
                padding: "10px 18px",
                border: primary ? "none" : "1px solid #b8b8b8",
                borderRadius: "9px",
                background: primary ? (options.confirmColor || "#5b45b5") : "#ffffff",
                color: primary ? "#ffffff" : "#333333",
                fontSize: "15px",
                fontWeight: "700",
                cursor: "pointer",
                touchAction: "manipulation"
            });
        }

        const okButton = document.createElement("button");
        okButton.type = "button";
        okButton.textContent = options.confirmText || (isConfirm ? "実行する" : "閉じる");
        styleButton(okButton, true);

        okButton.addEventListener("click", function () {
            closeRevivalDialog(options.onConfirm);
        });

        if (isConfirm) {
            const cancelButton = document.createElement("button");
            cancelButton.type = "button";
            cancelButton.textContent = options.cancelText || "キャンセル";
            styleButton(cancelButton, false);

            if (options.compactCancel) {
                buttons.style.flexWrap = "wrap";
                for (const button of [cancelButton, okButton]) {
                    button.style.width = "auto";
                    button.style.flex = "1 1 auto";
                    button.style.boxSizing = "border-box";
                }
                cancelButton.style.minWidth = "76px";
                cancelButton.style.paddingInline = "12px";
                okButton.style.paddingInline = "7px";
                okButton.style.whiteSpace = "nowrap";
            }

            cancelButton.addEventListener("click", function () {
                closeRevivalDialog(options.onCancel);
            });

            buttons.appendChild(cancelButton);
        }

        buttons.appendChild(okButton);
        dialog.appendChild(title);
        dialog.appendChild(messageElement);
        dialog.appendChild(buttons);
        overlay.appendChild(dialog);

        // 背景タップでは確認操作を確定させず、通知だけ閉じる
        overlay.addEventListener("click", function (event) {
            if (event.target === overlay && !isConfirm) {
                closeRevivalDialog();
            }
        });

        revivalDialogElement = overlay;
        document.body.appendChild(overlay);
        okButton.focus();
    }

    // ==========================================
    // メッセージ表示
    // ==========================================

    function showRevivalNotice(message, isError) {
        showRevivalDialog(message, {
            title: isError ? "エラー" : "お知らせ",
            confirmText: "閉じる"
        });
    }

    // ==========================================
    // QRコードによるバックアップ作成
    // ==========================================

    const PART_PREFIX = "SMASHBACKUP3:";
    const PART_SIZE = 2000;
    const ui = id => document.getElementById("revival" + id);
    let pages = [];
    let pageIndex = 0;
    let incoming = null;
    let operation = 0;

    function setBusy(busy) {
        ui("Create").disabled = busy || !!incoming;
        ui("Read").disabled = busy;
    }

    function cancelRead() {
        operation++;
        incoming = null;
        pendingRevivalBackup = null;
        ui("RestoreResult").style.display = "none";
        ui("QrFile").value = "";
        setBusy(false);
    }

    function progress(text) {
        ui("RestoreResult").style.display = "block";
        ui("RestoreMessage").textContent = text;
    }

    async function fingerprint(data) {
        if (!window.crypto?.subtle) {
            throw new Error("データ照合にはHTTPSでアプリを開いてください。");
        }
        const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data));
        return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
    }

    function scanCanvas(canvas) {
        const pixels = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
        return window.jsQR(pixels.data, pixels.width, pixels.height,
            { inversionAttempts: "attemptBoth" })?.data;
    }

    // 帯と識別情報はQRの白い余白の外に描く。保存するPNGそのものを再読取する。
    async function makePage(value, date, id, number, count) {
        const code = document.createElement("canvas");
        const card = document.createElement("canvas");
        const ctx = card.getContext("2d", { willReadFrequently: true });
        for (const size of [800, 960]) {
            new window.QRious({ element: code, value, size: size - 96, level: "L" });
            card.width = size;
            card.height = size + 216;
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, card.width, card.height);
            ctx.drawImage(code, 48, 160);
            ctx.fillStyle = "#14532d";
            ctx.fillRect(0, 0, size, 112);
            ctx.fillRect(0, size + 112, size, 104);
            ctx.fillStyle = "#ffffff";
            ctx.font = "bold 40px sans-serif";
            ctx.fillText("Smash!!!!", 32, 50);
            ctx.font = "bold 30px sans-serif";
            ctx.fillText("データ引継ぎ用バックアップ", 32, 93);
            ctx.textAlign = "right";
            ctx.fillStyle = "#ffe56b";
            ctx.font = "bold 54px sans-serif";
            ctx.fillText(number + " / " + count, size - 32, 76, size - 470);
            ctx.textAlign = "left";
            ctx.fillStyle = "#ffffff";
            ctx.font = "bold 29px sans-serif";
            ctx.fillText(date + "   ID " + id, 32, size + 155, size - 64);
            ctx.font = "26px sans-serif";
            ctx.fillText(count === 1 ? "この画像1枚で復元できます" :
                "復元には同じIDの全" + count + "枚が必要です", 32, size + 196);
            const image = new Image();
            image.src = card.toDataURL("image/png");
            await image.decode();
            ctx.drawImage(image, 0, 0);
            if (scanCanvas(card) === value) return image.src;
        }
        throw new Error(number + "枚目の読み取り検証に失敗しました。再作成してください。");
    }

    function displayPage(index) {
        if (!pages[index]) return;
        pageIndex = index;
        const page = pages[index];
        ui("QrCanvas").src = page.png;
        ui("Pager").hidden = pages.length === 1;
        ui("Prev").disabled = index === 0;
        ui("Next").disabled = index === pages.length - 1;
        ui("Page").textContent = (index + 1) + " / " + pages.length;
        const remaining = pages.filter(item => !item.requested).length;
        ui("BackupDate").textContent = page.label + (pages.length === 1 ? "" :
            (remaining ? "　あと" + remaining + "枚を保存してください" : "　全画像が保存されたか確認してください"));
        ui("Save").textContent = page.requested ? "この画像をもう一度保存" :
            (pages.length === 1 ? "QRコード画像を保存" : (index + 1) + "枚目を保存");
        ui("QrArea").style.display = "block";
    }

    ui("Prev").onclick = () => displayPage(pageIndex - 1);
    ui("Next").onclick = () => displayPage(pageIndex + 1);
    ui("CancelRead").onclick = cancelRead;

    async function createRevivalBackup() {
        if (ui("Create").disabled) return;
        clearRevivalQr();
        const token = operation;
        setBusy(true);
        try {
            const result = createBackup();
            if (!result.success) throw new Error(result.message);
            if (!window.QRious || !window.jsQR) throw new Error("QRライブラリを読み込めませんでした。");
            const data = result.data.slice(QR_PREFIX.length);
            const hash = await fingerprint(data);
            const id = hash.slice(0, 10).toUpperCase();
            const date = new Date(result.createdAt).toLocaleString("ja-JP", {
                year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit",
                minute:"2-digit", second:"2-digit", hourCycle:"h23"
            });
            const stamp = date.replace(/\D/g, "");
            const count = Math.ceil(data.length / PART_SIZE);
            const length = Math.ceil(data.length / count);
            const verified = [];
            for (let i = 0; i < count; i++) {
                if (token !== operation) return;
                ui("Create").textContent = "画像を検証中 " + (i + 1) + " / " + count;
                const part = data.slice(i * length, (i + 1) * length);
                const value = count === 1 ? QR_PREFIX + part :
                    PART_PREFIX + [hash, i + 1, count, part].join(":");
                const png = await makePage(value, date, id, i + 1, count);
                const suffix = String(i + 1).padStart(2, "0") + "of" + String(count).padStart(2, "0");
                verified.push({ png, label: date + "　ID " + id,
                    filename: "Smash_Backup_" + stamp + "_" + id + "_" + suffix + ".png" });
            }
            if (token !== operation) return;
            const decoded = decodeBackup(QR_PREFIX + data);
            if (!decoded.success || JSON.stringify(decoded.backup) !== result.json) {
                throw new Error("復元テストに失敗しました。");
            }
            pages = verified;
            displayPage(0);
            ui("QrArea").scrollIntoView({ block: "nearest" });
        } catch (error) {
            if (token === operation) showRevivalNotice(error.message, true);
        } finally {
            if (token === operation) {
                ui("Create").textContent = "QRコードを作成";
                setBusy(false);
            }
        }
    }

    function saveRevivalQr() {
        const page = pages[pageIndex];
        if (!page) return;
        const link = document.createElement("a");
        link.download = page.filename;
        link.href = page.png;
        link.click();
        page.requested = true;
        displayPage(pageIndex);
    }

    // ==========================================
    // 復元用ファイル選択画面を開く
    // ==========================================

    function openRevivalRestore() {

        const fileInput = document.getElementById("revivalQrFile");

        if (!fileInput) {

            showRevivalNotice(
                "QRコード読み取り用のファイル入力欄がありません。",
                true
            );

            return;

        }

        fileInput.value = "";

        fileInput.click();

    }


    // ==========================================
    // QRコード画像ファイルの読み取り
    // ==========================================

    async function readQrImage(file) {
        const url = URL.createObjectURL(file);
        try {
            const image = new Image();
            image.src = url;
            await image.decode();
            const canvas = document.createElement("canvas");
            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;
            canvas.getContext("2d").drawImage(image, 0, 0);
            return scanCanvas(canvas);
        } finally {
            URL.revokeObjectURL(url);
        }
    }

    function acceptQr(text) {
        const prefix = [QR_PREFIX, LEGACY_QR_PREFIX].find(p => text?.startsWith(p));
        if (prefix) {
            const single = text.slice(prefix.length);
            if (incoming && (incoming.count !== 1 || incoming.parts.get(1) !== single)) return false;
            incoming = { prefix, count: 1, parts: new Map([[1, single]]) };
            return true;
        }
        if (!text?.startsWith(PART_PREFIX)) return false;
        const match = /^([a-f0-9]{64}):([1-9]\d*):([1-9]\d*):([A-Za-z0-9+/]+=*)$/
            .exec(text.slice(PART_PREFIX.length));
        if (!match) return false;
        const [, hash, number, total, part] = match;
        const index = Number(number);
        const count = Number(total);
        if (!Number.isSafeInteger(count) || count < 2 || index > count || part.length > PART_SIZE) return false;
        if (!incoming) incoming = { hash, count, parts: new Map() };
        if (incoming.hash !== hash || incoming.count !== count) return false;
        if (incoming.parts.has(index)) return incoming.parts.get(index) === part;
        incoming.parts.set(index, part);
        return true;
    }

    async function readRevivalQrFile(event) {
        const files = Array.from(event.target.files || []);
        if (!files.length || ui("Read").disabled) return;
        if (!window.jsQR) {
            showRevivalNotice("QRコード読み取りライブラリを読み込めませんでした。", true);
            return;
        }
        if (!incoming) clearRevivalQr();
        const token = ++operation;
        setBusy(true);
        let skipped = 0;
        try {
            for (let i = 0; i < files.length; i++) {
                progress("画像を読み込み中 " + (i + 1) + " / " + files.length);
                let text;
                try {
                    text = await readQrImage(files[i]);
                } catch {
                    text = null;
                }
                if (token !== operation) return;
                if (!acceptQr(text)) skipped++;
            }
            const warning = skipped ? "別の組または読み取れない画像を" + skipped + "枚除外しました。\n" : "";
            if (!incoming) throw new Error(warning + "Smash!!!!のバックアップ画像を選んでください。");
            const { count, hash, parts, prefix = QR_PREFIX } = incoming;
            const id = hash?.slice(0, 10).toUpperCase();
            if (parts.size < count) {
                const missing = [];
                for (let n = 1; n <= count && missing.length < 12; n++) {
                    if (!parts.has(n)) missing.push(n);
                }
                progress(warning + "ID " + id + "　読込済み " + parts.size + " / " + count +
                    "\n不足番号 " + missing.join("、") + (count - parts.size > 12 ? "…" : "") +
                    "\n残りの画像を追加で選んでください。");
                ui("RestoreResult").scrollIntoView({ block: "nearest" });
                return;
            }

            // 全部揃ってから順番を復元。確認画面までは端末のデータに触れない。
            const data = Array.from({ length: count }, (_, i) => parts.get(i + 1)).join("");
            if (hash && await fingerprint(data) !== hash) {
                throw new Error("分割データが一致しません。同じIDの画像をすべて選び直してください。");
            }
            if (token !== operation) return;
            const decoded = decodeBackup(prefix + data);
            if (!decoded.success) throw new Error(decoded.message);
            incoming = null;
            ui("RestoreResult").style.display = "none";
            pendingRevivalBackup = decoded.backup;
            showRevivalRestoreConfirm(decoded.backup, warning +
                (hash ? "ID " + id + "　全" + count + "枚を照合しました。\n" : ""));
        } catch (error) {
            if (token !== operation) return;
            cancelRead();
            showRevivalNotice(error.message, true);
        } finally {
            if (token === operation) setBusy(false);
        }
    }

    // ==========================================
    // 復元前の確認
    // ==========================================

    function showRevivalRestoreConfirm(backup, summary = "") {
        const info =
            window.BackupManager.getBackupInfo(backup);

        if (!info) {
            pendingRevivalBackup = null;

            showRevivalNotice(
                "バックアップ情報を取得できませんでした。",
                true
            );
            return;
        }

        const dateText =
            new Date(info.createdAt).toLocaleString("ja-JP");

        const message =
            summary + "バックアップを読み取りました。\n\n" +
            "バックアップ日時：\n" +
            dateText +
            "\n\n" +
            "現在の引継ぎ対象データは、バックアップの内容に置き換わります。\n" +
            "バックアップに含まれていない対象データは削除されます。\n\n" +
            "データ引継ぎを実行しますか？";

        showRevivalDialog(message, {
            title: "データ引継ぎの確認",
            showCancel: true,
            confirmText: "引継ぎする",
            cancelText: "キャンセル",
            onConfirm: function () {
                restoreRevivalBackup();
            },
            onCancel: function () {
                pendingRevivalBackup = null;
                showRevivalNotice(
                    "データ引継ぎをキャンセルしました。",
                    false
                );
            }
        });
    }

    // ==========================================
    // データ引継ぎの実行
    // ==========================================

    function restoreRevivalBackup() {
        if (!pendingRevivalBackup) {
            showRevivalNotice(
                "復元するバックアップデータがありません。",
                true
            );
            return;
        }

        const validation =
            window.BackupManager.validateBackup(
                pendingRevivalBackup
            );

        if (!validation.valid) {
            showRevivalNotice(
                "バックアップデータが正しくありません。\n" + validation.message,
                true
            );

            pendingRevivalBackup = null;
            return;
        }

        const result =
            window.BackupManager.restoreBackup(
                pendingRevivalBackup
            );

        if (!result.success) {
            let message = result.message;

            if (result.rollback) {
                message =
                    "復元に失敗しました。\n" +
                    "復元前のデータに戻しました。\n\n" +
                    result.message;
            } else {
                message +=
                    "\n\n元のデータに戻せたことを確認できませんでした。";
            }

            showRevivalNotice(
                message,
                true
            );

            pendingRevivalBackup = null;
            return;
        }

        pendingRevivalBackup = null;

        showRevivalRestoreComplete(result);
    }

    // ==========================================
    // 引継ぎ完了
    // ==========================================

    function showRevivalRestoreComplete(result) {
        showRevivalDialog(
            "データ引継ぎが完了しました。\n\n" +
            "アプリを再読み込みして、引き継いだデータを反映しますか？",
            {
                title: "引継ぎ完了",
                showCancel: true,
                confirmText: "再読み込みして反映",
                compactCancel: true,
                cancelText: "あとで",
                onConfirm: function () {
                    window.location.reload();
                },
                onCancel: function () {
                    showRevivalNotice(
                        "データ引継ぎは完了しています。反映するにはアプリを再読み込みしてください。",
                        false
                    );
                }
            }
        );
    }

    // ==========================================
    // 画面外クリックでモーダルを閉じる
    // ==========================================

    document.addEventListener("click", function (event) {
        const modal =
            document.getElementById("revivalModal");

        if (
            modal &&
            event.target === modal
        ) {
            closeRevivalModal();
        }
    });

    // ==========================================
    // HTMLから呼び出す関数を公開
    // ==========================================

    window.openRevivalModal =
        openRevivalModal;

    window.closeRevivalModal =
        closeRevivalModal;

    window.createRevivalBackup =
        createRevivalBackup;

    window.saveRevivalQr =
        saveRevivalQr;

    window.openRevivalRestore =
        openRevivalRestore;

    window.readRevivalQrFile =
        readRevivalQrFile;

    window.restoreRevivalBackup =
        restoreRevivalBackup;

})();
