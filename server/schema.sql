CREATE TABLE IF NOT EXISTS rentals (
 kit INTEGER PRIMARY KEY CHECK(kit BETWEEN 1 AND 5),
 phone TEXT,
 student TEXT,
 phone_hash TEXT NOT NULL,
 student_hash TEXT NOT NULL,
 token_hash TEXT NOT NULL,
 started_at INTEGER NOT NULL,
 ends_at INTEGER NOT NULL,
 amount INTEGER NOT NULL CHECK(amount BETWEEN 2000 AND 12000)
);

CREATE TABLE IF NOT EXISTS inquiries (
 id INTEGER PRIMARY KEY,
 phone TEXT NOT NULL,
 message TEXT NOT NULL,
 created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS inquiries_created_at ON inquiries(created_at);
