#!/bin/sh
# Tests the database rules for accounts (tools/supabase-schema.sql) on a local PostgreSQL 15+.
# Usage: test/db/run.sh [psql connection options], e.g. test/db/run.sh -h localhost -U postgres
# Creates and drops a scratch database "inhaassist_rls_test".
set -e
cd "$(dirname "$0")/../.."
P="psql -v ON_ERROR_STOP=1 -q $*"
$P -d postgres -c "drop database if exists inhaassist_rls_test" >/dev/null
$P -d postgres -c "create database inhaassist_rls_test" >/dev/null
$P -d inhaassist_rls_test -f test/db/stub.sql >/dev/null
$P -d inhaassist_rls_test -f tools/supabase-schema.sql >/dev/null 2>&1
$P -d inhaassist_rls_test -f tools/supabase-schema.sql >/dev/null 2>&1   # runs twice without errors
$P -d inhaassist_rls_test -f test/db/rls.sql | grep -q "ALL RLS CHECKS PASSED" && echo "Database rules: all checks passed"
$P -d postgres -c "drop database inhaassist_rls_test" >/dev/null
