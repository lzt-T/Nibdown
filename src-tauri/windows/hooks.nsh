; Nibdown Windows NSIS 安装/卸载钩子：为 Markdown 文档关联专属图标与默认应用能力

!macro NSIS_HOOK_POSTINSTALL
  ; 覆盖 Tauri 默认生成的 DefaultIcon，指向打包后的专属 .md 文档图标
  WriteRegStr SHCTX "Software\Classes\Nibdown.Markdown\DefaultIcon" "" "$\"$INSTDIR\icons\md-doc.ico$\",0"

  ; 注册 OpenWithProgids，确保 Windows 10/11 右键「打开方式」与「默认应用」可识别 Nibdown
  WriteRegStr SHCTX "Software\Classes\.md\OpenWithProgids" "Nibdown.Markdown" ""
  WriteRegStr SHCTX "Software\Classes\.markdown\OpenWithProgids" "Nibdown.Markdown" ""

  ; 注册 Windows 默认应用 Capabilities
  WriteRegStr SHCTX "Software\Nibdown\Capabilities" "ApplicationName" "Nibdown"
  WriteRegStr SHCTX "Software\Nibdown\Capabilities" "ApplicationDescription" "Lightweight, local-first cross-platform Markdown editor"
  WriteRegStr SHCTX "Software\Nibdown\Capabilities\FileAssociations" ".md" "Nibdown.Markdown"
  WriteRegStr SHCTX "Software\Nibdown\Capabilities\FileAssociations" ".markdown" "Nibdown.Markdown"
  WriteRegStr SHCTX "Software\RegisteredApplications" "Nibdown" "Software\Nibdown\Capabilities"

  ; 通知资源管理器刷新文件图标缓存
  System::Call 'Shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; 清理 OpenWithProgids 与默认应用注册项
  DeleteRegValue SHCTX "Software\Classes\.md\OpenWithProgids" "Nibdown.Markdown"
  DeleteRegValue SHCTX "Software\Classes\.markdown\OpenWithProgids" "Nibdown.Markdown"
  DeleteRegValue SHCTX "Software\RegisteredApplications" "Nibdown"
  DeleteRegKey SHCTX "Software\Nibdown\Capabilities"
  DeleteRegKey /ifempty SHCTX "Software\Nibdown"

  ; 卸载后通知资源管理器刷新图标缓存
  System::Call 'Shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend
