// 阻止 Windows 发布构建时额外弹出控制台窗口
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    nibdown_lib::run()
}
