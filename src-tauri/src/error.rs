use serde::Serialize;
use thiserror::Error;

/// Nibdown 统一应用错误类型，序列化为结构化 `{ code, message }` 返回给前端
#[derive(Debug, Error)]
pub enum AppError {
    #[error("路径无效或文件名不合法: {0}")]
    InvalidPath(String),

    #[error("路径超出当前授权范围: {0}")]
    PathNotAuthorized(String),

    #[error("目标已存在: {0}")]
    AlreadyExists(String),

    #[error("目标文件或目录不存在: {0}")]
    NotFound(String),

    #[error("文件为只读状态，无法保存: {0}")]
    ReadOnly(String),

    #[error("不支持的图片格式: {0}")]
    UnsupportedImage(String),

    #[error("图片体积超出限制（最大 {max_mb} MB）")]
    ImageTooLarge { max_mb: usize },

    #[error("文件读写失败: {0}")]
    Io(#[from] std::io::Error),

    #[error("内部状态异常: {0}")]
    Internal(String),

    #[error("更新操作失败: {0}")]
    Updater(String),

    #[error("安装包完整性校验失败: {0}")]
    UpdateChecksumMismatch(String),

    #[error("已取消下载更新")]
    UpdateCancelled,

    #[error("当前环境不支持应用内更新: {0}")]
    UpdateNotSupported(String),

    #[error("尚未配置更新验签公钥")]
    UpdateNotConfigured,

    #[error("不支持的外部文件格式: {0}")]
    UnsupportedExternalFile(String),

    #[error("外部文件体积超出限制（最大 {max_mb} MB）")]
    ExternalFileTooLarge { max_mb: usize },

    #[error("无法读取外部文件: {0}")]
    ExternalFileReadFailed(String),
}

/// 前端可消费的序列化错误载荷
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct SerializedError<'a> {
    code: &'a str,
    message: String,
}

impl AppError {
    /// 返回稳定错误码供前端按场景国际化提示
    pub fn code(&self) -> &'static str {
        match self {
            Self::InvalidPath(_) => "INVALID_PATH",
            Self::PathNotAuthorized(_) => "PATH_NOT_AUTHORIZED",
            Self::AlreadyExists(_) => "ALREADY_EXISTS",
            Self::NotFound(_) => "NOT_FOUND",
            Self::ReadOnly(_) => "READ_ONLY",
            Self::UnsupportedImage(_) => "UNSUPPORTED_IMAGE",
            Self::ImageTooLarge { .. } => "IMAGE_TOO_LARGE",
            Self::Io(_) => "IO_ERROR",
            Self::Internal(_) => "INTERNAL_ERROR",
            Self::Updater(_) => "UPDATER_ERROR",
            Self::UpdateChecksumMismatch(_) => "UPDATE_CHECKSUM_MISMATCH",
            Self::UpdateCancelled => "UPDATE_CANCELLED",
            Self::UpdateNotSupported(_) => "UPDATE_NOT_SUPPORTED",
            Self::UpdateNotConfigured => "UPDATE_NOT_CONFIGURED",
            Self::UnsupportedExternalFile(_) => "UNSUPPORTED_EXTERNAL_FILE",
            Self::ExternalFileTooLarge { .. } => "EXTERNAL_FILE_TOO_LARGE",
            Self::ExternalFileReadFailed(_) => "EXTERNAL_FILE_READ_FAILED",
        }
    }
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        SerializedError {
            code: self.code(),
            message: self.to_string(),
        }
        .serialize(serializer)
    }
}

pub type AppResult<T> = Result<T, AppError>;
