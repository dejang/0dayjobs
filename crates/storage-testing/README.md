# storage-testing

Throwaway databases for the tests of [storage](../storage) and of the crates that use it. Only ever a dev-dependency.

```rust
TestDatabase::from_env()?
    .run(|storage| async move {
        // `storage` has an empty, migrated database of its own.
        Ok(())
    })
    .await
```

`run_empty` passes the address of a database without the migrations, and the directory that holds them. Both drop the database afterwards, also when the test fails or panics.

Needs `DATABASE_URL`: a Postgres server on which the role may create databases.
