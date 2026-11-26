use htmd::{
    HtmlToMarkdown,
    options::{BulletListMarker, HeadingStyle, Options},
};

fn looks_like_html(input: &str) -> bool {
    let lower = input.to_ascii_lowercase();
    [
        "<p", "<div", "<ul", "<ol", "<li", "<br", "<h1", "<h2", "<h3", "<h4", "<h5", "<h6",
        "<strong", "<b", "<em", "<i", "<a ", "<span", "<section", "<article", "<table", "<tr",
        "<td",
    ]
    .iter()
    .any(|tag| lower.contains(tag))
}

pub fn to_markdown(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }

    let (is_html, source) = if looks_like_html(trimmed) {
        (true, trimmed.to_string())
    } else if trimmed.contains("&lt;") {
        let decoded = html_escape::decode_html_entities(trimmed).into_owned();
        if looks_like_html(&decoded) {
            (true, decoded)
        } else {
            (false, decoded)
        }
    } else {
        (
            false,
            html_escape::decode_html_entities(trimmed).into_owned(),
        )
    };

    let raw_md = if is_html {
        let converter = HtmlToMarkdown::builder()
            .skip_tags(vec!["script", "style", "iframe", "noscript"])
            .options(Options {
                heading_style: HeadingStyle::Atx,
                bullet_list_marker: BulletListMarker::Dash,
                ul_bullet_spacing: 1,
                ol_number_spacing: 1,
                ..Options::default()
            })
            .build();
        converter.convert(&source).unwrap_or(source)
    } else {
        source
    };

    let normalized = raw_md.replace("\r\n", "\n").replace('\u{00a0}', " ");
    let mut cleaned = String::with_capacity(normalized.len());
    let mut blank_run = 0usize;
    for line in normalized.lines() {
        let line = line.trim_end();
        if line.is_empty() {
            blank_run += 1;
            if blank_run <= 1 && !cleaned.is_empty() {
                cleaned.push('\n');
            }
        } else {
            if !cleaned.is_empty() {
                cleaned.push('\n');
            }
            blank_run = 0;
            cleaned.push_str(line);
        }
    }

    let result = cleaned.trim().to_string();
    (!result.is_empty()).then_some(result)
}

#[cfg(test)]
mod tests {
    use super::to_markdown;

    #[test]
    fn converts_html_to_clean_markdown_and_strips_scripts() {
        let html = r#"
            <h2>About the Role</h2>
            <p>Build <strong>fast</strong> systems with <a href="https://rust-lang.org">Rust</a>.</p>
            <ul><li>Write clean code</li><li>Ship daily</li></ul>
            <script>alert("xss")</script>
        "#;
        let md = to_markdown(html).unwrap_or_default();
        assert!(md.contains("## About the Role"), "{md}");
        assert!(md.contains("**fast**"), "{md}");
        assert!(md.contains("[Rust](https://rust-lang.org)"), "{md}");
        assert!(md.contains("- Write clean code"), "{md}");
        assert!(md.contains("- Ship daily"), "{md}");
        assert!(!md.contains("alert"), "{md}");
    }

    #[test]
    fn decodes_greenhouse_entity_escaped_html() {
        let escaped = "&lt;h3&gt;Requirements&lt;/h3&gt;&lt;ul&gt;&lt;li&gt;Rust &amp;amp; SQL&lt;/li&gt;&lt;/ul&gt;";
        let md = to_markdown(escaped).unwrap_or_default();
        assert!(md.contains("### Requirements"), "{md}");
        assert!(md.contains("- Rust \\& SQL"), "{md}");
    }

    #[test]
    fn preserves_plain_text_paragraphs_and_handles_empty() {
        let plain = "First paragraph.\r\n\r\n\r\nSecond paragraph &amp; more.";
        assert_eq!(
            to_markdown(plain).as_deref(),
            Some("First paragraph.\n\nSecond paragraph & more.")
        );
        assert_eq!(to_markdown("   \n\t  "), None);
    }
}
