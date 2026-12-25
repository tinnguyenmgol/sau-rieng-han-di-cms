-- Bộ đếm lượt xem: chỉ có số tổng theo ngày, không có dòng nào gắn với một người.
CREATE TABLE IF NOT EXISTS stats (
  day TEXT NOT NULL,
  metric TEXT NOT NULL,
  key TEXT NOT NULL DEFAULT '',
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, metric, key)
);
