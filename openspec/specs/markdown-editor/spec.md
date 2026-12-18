# markdown-editor Specification

## Purpose

Defines the rich WYSIWYG Markdown editing experience, lossless WYSIWYG-to-source mode switching, save workflow coordination, and read-only protection in Nibdown.

## Requirements

### Requirement: WYSIWYG Markdown editing experience
The system SHALL provide a WYSIWYG Markdown editor supporting CommonMark, GFM, KaTeX math, syntax-highlighted code blocks, CJK-friendly formatting, slash commands, selection toolbar, and in-document find and replace.

#### Scenario: Open and edit rich Markdown content
- **WHEN** the user opens a `.md` file containing headings, GFM tables, task lists, math equations, or fenced code blocks
- **THEN** the editor renders the formatted content inline and allows direct WYSIWYG editing with in-document `Ctrl/Cmd+F` search and replace

#### Scenario: Configure shortcut mode without host collision
- **WHEN** the editor initializes on desktop or mobile
- **THEN** the editor applies a non-conflicting formatting shortcut modifier mode and preserves host application shortcuts such as save

### Requirement: Lossless WYSIWYG and raw source mode switching
The system SHALL allow users to toggle between WYSIWYG view and raw Markdown source view while preserving document content and dirty state.

#### Scenario: Toggle from WYSIWYG to source mode and back without edits
- **WHEN** the user switches a clean document from WYSIWYG mode to raw Markdown source mode and switches back without making changes
- **THEN** the system preserves the document content and keeps the document clean without triggering false unsaved state

#### Scenario: Edits in source mode sync back to WYSIWYG
- **WHEN** the user modifies Markdown syntax in source mode and switches back to WYSIWYG mode
- **THEN** the editor renders the updated Markdown structure and preserves the unsaved dirty state until saved

### Requirement: Explicit save and debounced dirty tracking
The system SHALL track document modifications with debounced updates and flush pending edits immediately when the user triggers an explicit save.

#### Scenario: Save via keyboard shortcut or save button
- **WHEN** the user presses `Ctrl+S` (or `Cmd+S` on macOS) or activates the Save control while edits exist
- **THEN** the system flushes any pending debounced editor output, writes the serialized Markdown to disk, and clears the unsaved indicator

### Requirement: Read-only protection for unwritable files
The system SHALL switch the editor into read-only mode when the opened file cannot be modified on disk.

#### Scenario: Open a read-only Markdown file
- **WHEN** the user opens a file that lacks write permission
- **THEN** the system displays a read-only indicator, disables destructive edits and save actions, and continues allowing reading and in-document search
