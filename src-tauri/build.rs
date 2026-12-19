fn main() {
    // 监听图标文件变更，避免替换图标后 Cargo 复用旧的 Windows 资源缓存（resource.lib）
    for path in [
        "icons",
        "icons/icon.ico",
        "icons/md-doc.ico",
        "icons/icon.png",
        "icons/32x32.png",
        "icons/64x64.png",
        "icons/128x128.png",
        "icons/128x128@2x.png",
    ] {
        println!("cargo:rerun-if-changed={path}");
    }
    tauri_build::build()
}
