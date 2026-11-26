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

diesel::joinable!(user_identities -> users (user_id));

diesel::allow_tables_to_appear_in_same_query!(users, user_identities);
