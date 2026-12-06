// Accounts: sign in with an Inha Google account, profiles, photos on board posts, replies
// and sync. They run on the team's Supabase project (setup: docs/ACCOUNTS_SETUP.md).
//
// url: the project address, e.g. https://abcdefghijkl.supabase.co
// key: the project's publishable ("anon") key. It is meant to be public: the database rules in
//      tools/supabase-schema.sql decide who may read and write what.
// Leave url empty to keep accounts off (the board then uses the Google Sheet, data/board-config.js).
window.INHA_CLOUD = {
  url: "https://iztestrkubyatrizlnyj.supabase.co",
  key: "sb_publishable_zG5jrsRxTLNtlLoXb-yRNw_h5YGZRku",
  domains: ["inha.edu", "inha.ac.kr"]
};
