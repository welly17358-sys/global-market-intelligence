V2.1 更新測試版
Supabase SQL Editor 執行 sql/v21.sql（不重跑 schema.sql）。
上傳本包所有檔案至原 repository 對應位置；保留原 config.js 和 GitHub Secrets。
Actions → Market data sync → Run workflow。查看兩市場日期與筆數。官方端點格式及日期尚未實網驗證；若不符會拒絕寫入，請提供 log。
Backfill market history：days=90、batch=10，分批手動執行。90 為平日掃描範圍，不是 90 個交易日。完整日期會跳過，部分日期會重試；假日或未發布日期也可能重試，必要時調整批次。歷史覆蓋以目前公司清單為基準，不能代表當時上市名單。
容量 350 MB 提醒，400 MB 停止回補，450 MB 停止行情寫入；非自動封存或刪除。新聞與摘要尚未納入硬性容量控制。請定期檢查 Supabase Dashboard。
尚未實作歷史封存、交易所休市日曆、公司退市狀態清理、鉅亨及 MOPS 接入。均量沿用原本相鄰資料計算，缺日可能失真。
