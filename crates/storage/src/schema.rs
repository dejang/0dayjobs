diesel::table! {
    users (id) {
        id -> Uuid,
        fname -> Text,
        lname -> Nullable<Text>,
        email -> Citext,
        date_joined -> Timestamptz,
    }
}
