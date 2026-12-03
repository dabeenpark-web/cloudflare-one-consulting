CREATE TABLE IF NOT EXISTS scan_options (
    id INTEGER PRIMARY KEY CHECK(id=1),
    products TEXT NOT NULL DEFAULT '["ZTNA","SWG","DLP","CASB"]',
    company_email_domains TEXT NOT NULL DEFAULT ''
);
