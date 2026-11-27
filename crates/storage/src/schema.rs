diesel::table! {
    users (id) {
        id -> Uuid,
        fname -> Text,
        lname -> Nullable<Text>,
        email -> Citext,
        date_joined -> Timestamptz,
        picture -> Nullable<Text>,
    }
}

diesel::table! {
    user_identities (id) {
        id -> Uuid,
        user_id -> Uuid,
        provider -> Text,
        provider_subject -> Text,
        created_at -> Timestamptz,
    }
}

diesel::table! {
    jobs (id) {
        id -> Uuid,
        provider -> Text,
        company_slug -> Text,
        company_name -> Nullable<Text>,
        external_id -> Text,
        title -> Text,
        location -> Nullable<Text>,
        is_remote -> Nullable<Bool>,
        workplace_type -> Nullable<Text>,
        department -> Nullable<Text>,
        published_at -> Nullable<Timestamptz>,
        updated_at -> Nullable<Timestamptz>,
        url -> Text,
        apply_url -> Nullable<Text>,
        description -> Nullable<Text>,
        created_at -> Timestamptz,
    }
}

diesel::table! {
    extractor_runs (id) {
        id -> Uuid,
        ran_at -> Timestamptz,
    }
}

diesel::table! {
    job_stats (id) {
        id -> Bool,
        total_jobs -> Int8,
        remote_jobs -> Int8,
        updated_at -> Timestamptz,
    }
}

diesel::table! {
    companies (provider, slug) {
        provider -> Text,
        slug -> Text,
        name -> Nullable<Text>,
        job_count -> Int8,
        updated_at -> Timestamptz,
    }
}

diesel::table! {
    saved_searches (id) {
        id -> Uuid,
        user_id -> Uuid,
        name -> Text,
        keywords -> Nullable<Text>,
        location -> Nullable<Text>,
        published_within_hours -> Nullable<Int4>,
        published_after -> Nullable<Timestamptz>,
        created_at -> Timestamptz,
        updated_at -> Timestamptz,
    }
}

diesel::joinable!(user_identities -> users (user_id));
diesel::joinable!(saved_searches -> users (user_id));

diesel::allow_tables_to_appear_in_same_query!(
    users,
    user_identities,
    jobs,
    extractor_runs,
    job_stats,
    companies,
    saved_searches
);
