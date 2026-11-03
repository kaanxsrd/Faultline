/**
 * Faultline's code colours, as a Shiki (TextMate) theme. Code panels are dark
 * in both site themes, so there is one dark palette: ember keywords, sky
 * functions, green strings, amber numbers and flags, violet keys, quiet comments.
 * Plain data, so next.config.ts can hand it to the MDX pipeline.
 */
export const codeTheme = {
  name: "faultline-dark",
  type: "dark" as const,
  colors: {
    "editor.background": "#0f0f12",
    "editor.foreground": "#e4e4e7",
  },
  tokenColors: [
    { settings: { foreground: "#e4e4e7" } },
    {
      scope: ["comment", "punctuation.definition.comment", "string.comment"],
      settings: { foreground: "#71717a", fontStyle: "italic" },
    },
    {
      scope: [
        "keyword",
        "storage",
        "storage.type",
        "storage.modifier",
        "keyword.control",
        "keyword.operator.new",
        "keyword.operator.expression",
        "variable.language.this",
      ],
      settings: { foreground: "#f0794a" },
    },
    {
      scope: ["string", "string.quoted", "string.template", "markup.inline.raw"],
      settings: { foreground: "#86efac" },
    },
    {
      scope: ["punctuation.definition.template-expression", "punctuation.section.embedded"],
      settings: { foreground: "#f0794a" },
    },
    {
      scope: [
        "constant.numeric",
        "constant.language",
        "constant.character",
        "constant.other.option",
        "constant.other.placeholder",
        "support.constant",
      ],
      settings: { foreground: "#fbbf24" },
    },
    {
      scope: [
        "entity.name.function",
        "support.function",
        "meta.function-call entity.name.function",
        "entity.name.command",
        "support.function.builtin.shell",
      ],
      settings: { foreground: "#7dd3fc" },
    },
    {
      scope: [
        "entity.name.type",
        "entity.name.class",
        "support.type",
        "support.class",
        "entity.other.inherited-class",
      ],
      settings: { foreground: "#f0abfc" },
    },
    {
      scope: [
        "support.type.property-name",
        "meta.object-literal.key",
        "variable.other.property",
        "variable.other.object.property",
        "entity.name.tag",
        "entity.other.attribute-name",
        "variable.other.env",
        "variable.other.normal.shell",
        "variable.other.readwrite.shell",
        "keyword.other.definition.ini",
      ],
      settings: { foreground: "#c4b5fd" },
    },
    {
      scope: ["variable.parameter", "meta.parameters variable"],
      settings: { foreground: "#fde68a" },
    },
    {
      scope: [
        "punctuation",
        "meta.brace",
        "keyword.operator",
        "keyword.operator.assignment",
        "punctuation.separator",
        "punctuation.terminator",
      ],
      settings: { foreground: "#a1a1aa" },
    },
    {
      scope: ["markup.heading", "entity.name.section"],
      settings: { foreground: "#f0794a", fontStyle: "bold" },
    },
    // Shell: plain arguments read as text, so commands (sky) and flags (amber) stand out.
    {
      scope: ["string.unquoted.argument.shell", "string.unquoted.shell"],
      settings: { foreground: "#e4e4e7" },
    },
    {
      scope: [
        "string.unquoted.argument.shell constant.other.option",
        "constant.other.option.shell",
      ],
      settings: { foreground: "#fbbf24" },
    },
    { scope: ["invalid", "markup.deleted"], settings: { foreground: "#f87171" } },
    { scope: ["markup.inserted"], settings: { foreground: "#86efac" } },
  ],
};
