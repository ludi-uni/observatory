-- Observatory schema migrations are executed by PostgresStorage during service startup.
-- Keeping this bootstrap file valid and side-effect free ensures local and OCI compose
-- use the same forward-only migration path, including existing databases.
SELECT 1;
