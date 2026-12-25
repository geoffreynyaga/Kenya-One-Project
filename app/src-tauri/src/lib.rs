//! The Ostrich desktop shell.
//!
//! This crate owns the desktop window. Engineering calculations live in
//! TypeScript under `app/src/compute/` and `app/src/domain/`.

/// Build and run the application.
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("failed to start the Ostrich window");
}
