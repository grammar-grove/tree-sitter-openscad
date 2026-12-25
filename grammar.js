/* eslint-disable arrow-parens */
/* eslint-disable camelcase */
/* eslint-disable-next-line spaced-comment */
/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

/**
 * Creates a rule to match one or more of the rules separated by the separator
 * and optionally adds a trailing separator (default is false).
 *
 * @param {Rule} rule
 * @param {string} separator - The separator to use.
 * @param {boolean?} trailing_separator - The trailing separator to use.
 *
 * @return {SeqRule}
 *
 */
const listSeq = (rule, separator, trailing_separator = false) =>
  trailing_separator
    ? seq(rule, repeat(seq(separator, rule)), optional(separator))
    : seq(rule, repeat(seq(separator, rule)));

/**
 * Creates a rule to match one or more of the rules separated by a comma
 * and optionally adds a trailing separator (default is false).
 *
 * @param {Rule} rule
 * @param {boolean?} trailing_separator - The trailing separator to use.
 *
 * @return {SeqRule}
 *
 */
function commaSep1(rule, trailing_separator = false) {
  // return seq(rule, repeat(seq(',', rule)))
  return listSeq(rule, ",", trailing_separator);
}

/**
 * Creates a rule to optionally match one or more of the rules separated
 * by a comma and optionally adds a trailing separator (default is false).
 *
 * @param {Rule} rule
 * @param {boolean?} trailing_separator - The trailing separator to use.
 *
 * @return {ChoiceRule}
 *
 */
function commaSep(rule, trailing_separator = false) {
  return optional(commaSep1(rule, trailing_separator));
}

/**
 * This callback should take a rule and places it in between a group (e.g. parentheses).
 * @callback GroupingCallback
 * @param {Rule} rule
 *
 * @return {SeqRule}
 */

/**
 * Creates a rule that accepts another rule with optional grouping symbols.
 *
 * @param {GroupingCallback} grouping
 * @param {Rule} rule
 *
 * @return {ChoiceRule}
 */
function opt_grouping(grouping, rule) {
  return choice(grouping(rule), rule);
}

/**
 * Creates a rule to match a rule surrounded by parentheses.
 *
 * @param {Rule} rule
 *
 * @return {SeqRule}
 */
function parens(rule) {
  return seq("(", rule, ")");
}

/**
 * Creates a rule to match a rule surrounded by brackets.
 *
 * @param {Rule} rule
 *
 * @return {SeqRule}
 */
function brackets(rule) {
  return seq("[", rule, "]");
}

/**
 * Creates a rule to match a rule surrounded by curly brackets.
 *
 * @param {Rule} rule
 *
 * @return {SeqRule}
 */
function curlies(rule) {
  return seq("{", rule, "}");
}

/**
 * Creates a rule that matches a keyword followed by its "effect",
 * and then a block.
 *
 * @param {String} keyword
 * @param {Rule} effect
 * @param {Rule} block
 *
 * @return {SeqRule}
 */
function bodied_block(keyword, effect, block) {
  return seq(keyword, effect, field("body", block));
}

/**
 * Creates a rule that matches a binary operator in between two rules.
 * The two rules are then assigned field names left and right respectively.
 *
 * @param {String} operator
 * @param {Rule} rule
 *
 * @return {SeqRule}
 */
function binary_operator(operator, rule) {
  return seq(field("left", rule), operator, field("right", rule));
}

module.exports = grammar({
  name: "openscad",

  extras: ($) => [
    $.comment,
    // OpenSCAD also treats U+00A0 (no-break space) and U+FEFF as whitespace.
    /[\s\u00A0\uFEFF]/,
  ],

  supertypes: ($) => [$.literal, $.expression, $.number],

  word: ($) => $.identifier,

  rules: {
    source_file: ($) => repeat($._item),

    // OpenSCAD's lexer reads `use <...>` wherever it stands, so it is accepted in a block too.
    _item: ($) =>
      choice($.use_statement, seq($.assignment, ";"), $._statement, $.module_declaration, $.function_declaration),

    // modules
    module_declaration: ($) =>
      seq("module", field("name", $.identifier), field("parameters", $.parameters_declaration), field("body", $._item)),
    parameters_declaration: ($) => parens(seq(commaSep($._parameter_declaration), optional(","))),
    // TODO: segment assigment so that parameters can have the LHS highlighted as @parameter
    // and the RHS as either @variable or @constant
    _parameter_declaration: ($) => choice(alias($._variable_name, $.parameter), $.assignment),

    // function declarations are slightly different from $.function, which is for
    // function literals
    function_declaration: ($) =>
      seq(
        "function",
        field("name", $.identifier),
        field("parameters", $.parameters_declaration),
        "=",
        $.expression,
        ";",
      ),

    // statements are language constructs that can create objects
    _statement: ($) =>
      choice(
        $.for_block,
        $.intersection_for_block,
        $.if_block,
        $.let_block,
        $.assign_block,
        $.union_block,
        $.modifier_chain,
        $.transform_chain,
        $.include_statement,
        $.assert_statement,
        ";",
      ),

    // use/include statements
    // These are called statements, but use statements aren't included in
    // $._statement because they can't be used in all the same places as other
    // statements
    include_statement: ($) => seq("include", $.include_path),
    use_statement: ($) => seq("use", $.include_path),
    include_path: (_) => /<[^>]*>/,
    assignment: ($) => seq(field("left", $._variable_name), "=", field("right", $.expression)),
    // `use` and `include` are directives only before `<`, and `assign` is not a keyword to OpenSCAD.
    _contextual_name: ($) => alias(choice("use", "include", "assign"), $.identifier),
    union_block: ($) => curlies(repeat($._item)),

    // control-flow blocks
    for_block: ($) => bodied_block("for", $.parenthesized_assignments, $._statement),
    intersection_for_block: ($) => bodied_block("intersection_for", $.parenthesized_assignments, $._statement),
    let_block: ($) => bodied_block("let", $.parenthesized_assignments, $._statement),
    assign_block: ($) => bodied_block("assign", $.parenthesized_assignments, $._statement),
    if_block: ($) =>
      prec.right(
        seq(
          "if",
          field("condition", $.parenthesized_expression),
          field("consequence", $._statement),
          optional(field("alternative", seq("else", $._statement))),
        ),
      ),

    // function calls
    modifier_chain: ($) => seq($.modifier, $._statement),
    modifier: (_) => choice("*", "!", "#", "%"),
    transform_chain: ($) => seq($.module_call, $._statement),
    // `assign(...)` is left to `assign_block`.
    module_call: ($) =>
      seq(
        field("name", choice($.identifier, alias(choice("use", "include"), $.identifier))),
        field("arguments", $.arguments),
      ),
    arguments: ($) => parens(optional($._argument_list)),

    // OpenSCAD takes any argument list here; positional values are valid syntax.
    parenthesized_assignments: ($) => parens(optional($._argument_list)),
    _argument_list: ($) => commaSep1(choice($.assignment, $.expression), true),
    parenthesized_expression: ($) => parens($.expression),
    condition_update_clause: ($) =>
      parens(
        seq(
          field("initializer", optional($._argument_list)),
          ";",
          field("condition", $.expression),
          ";",
          field("update", optional($._argument_list)),
        ),
      ),

    // expressions are syntax trees that result in values (not objects)
    expression: ($) =>
      choice(
        $.parenthesized_expression,
        $.unary_expression,
        $.binary_expression,
        $.ternary_expression,
        $.let_expression,
        $.function_call,
        $.index_expression,
        $.dot_index_expression,
        $.assert_expression,
        $.echo_expression,
        $.literal,
        $._variable_name,
      ),
    let_expression: ($) => prec.right(bodied_block("let", $.parenthesized_assignments, $.expression)),

    // atoms that create immediate values
    literal: ($) => choice($.string, $.number, $.boolean, $.undef, $.function, $.range, $.list),

    // compound atoms that are still literals
    function: ($) => seq("function", field("parameters", $.parameters_declaration), field("body", $.expression)),
    range: ($) =>
      brackets(
        seq(
          field("start", $.expression),
          optional(seq(":", field("increment", $.expression))),
          ":",
          field("end", $.expression),
        ),
      ),

    list: ($) => brackets(seq(commaSep($._comprehension_cell, true))),
    _comprehension_cell: ($) =>
      choice($.expression, opt_grouping(parens, $.each), opt_grouping(parens, $.list_comprehension)),
    each: ($) => seq("each", $._comprehension_cell),

    list_comprehension: ($) => seq(choice($.for_clause, $.if_clause, $.let_clause)),
    // A `let` followed by a plain expression is a `let_expression`, so this one
    // only takes another comprehension element.
    let_clause: ($) =>
      seq(
        "let",
        $.parenthesized_assignments,
        choice(opt_grouping(parens, $.each), opt_grouping(parens, $.list_comprehension)),
      ),
    for_clause: ($) =>
      seq("for", choice($.parenthesized_assignments, $.condition_update_clause), $._comprehension_cell),
    if_clause: ($) =>
      prec.right(
        seq(
          "if",
          field("condition", $.parenthesized_expression),
          field("consequence", $._comprehension_cell),
          optional(seq("else", field("alternative", $._comprehension_cell))),
        ),
      ),

    // operations on expressions
    function_call: ($) => prec(13, seq(field("function", $.expression), field("arguments", $.arguments))),
    index_expression: ($) => prec(13, seq(field("value", $.expression), brackets(field("index", $.expression)))),
    dot_index_expression: ($) => prec(13, seq(field("value", $.expression), ".", field("index", $._variable_name))),
    // Below `^`: `-2^2` is `-(2^2)`. A sign is always this operator, never part of a number.
    unary_expression: ($) => prec(11, seq(choice("!", "-", "+", "~"), $.expression)),
    binary_expression: ($) =>
      choice(
        prec.left(2, binary_operator("||", $.expression)),
        prec.left(3, binary_operator("&&", $.expression)),
        prec.left(4, binary_operator("==", $.expression)),
        prec.left(4, binary_operator("!=", $.expression)),
        prec.left(5, binary_operator("<", $.expression)),
        prec.left(5, binary_operator(">", $.expression)),
        prec.left(5, binary_operator("<=", $.expression)),
        prec.left(5, binary_operator(">=", $.expression)),
        prec.left(6, binary_operator("|", $.expression)),
        prec.left(7, binary_operator("&", $.expression)),
        prec.left(8, binary_operator("<<", $.expression)),
        prec.left(8, binary_operator(">>", $.expression)),
        prec.left(9, binary_operator("+", $.expression)),
        prec.left(9, binary_operator("-", $.expression)),
        prec.left(10, binary_operator("*", $.expression)),
        prec.left(10, binary_operator("/", $.expression)),
        prec.left(10, binary_operator("%", $.expression)),
        prec.right(12, binary_operator("^", $.expression)),
      ),
    ternary_expression: ($) =>
      prec.right(
        1,
        seq(
          field("condition", $.expression),
          "?",
          field("consequence", $.expression),
          ":",
          field("alternative", $.expression),
        ),
      ),

    // `assert` is both a statement, followed by a statement, and an expression,
    // followed by an optional expression. `echo` is an expression in the same
    // form; as a statement it parses as a module call.
    _assert_clause: ($) => seq("assert", $.arguments),
    assert_statement: ($) => seq($._assert_clause, $._statement),
    assert_expression: ($) => prec.right(seq($._assert_clause, optional($.expression))),
    echo_expression: ($) => prec.right(seq("echo", $.arguments, optional($.expression))),

    // valid names for variables, functions, and modules
    // As in OpenSCAD's lexer, a name may start with digits (`8bit_font`, `2e`, `3x_scale`) wherever it reads as more
    // than the number `1e5` or `0x1F`. ~keep
    identifier: (_) =>
      token(
        choice(
          /[\p{XID_Start}_]\p{XID_Continue}*/,
          /\d+[_a-df-wyzA-DF-WYZ]\p{XID_Continue}*/,
          /\d+[eE](\d*[_a-zA-Z]\p{XID_Continue}*)?/,
          /0x([0-9a-fA-F]*[_g-zG-Z]\p{XID_Continue}*)?/,
          /0X\p{XID_Continue}*/,
          /([1-9]\d*|0\d+)[xX]\p{XID_Continue}*/,
        ),
      ),
    special_variable: ($) => seq("$", $.identifier),
    _variable_name: ($) => choice($.identifier, $._contextual_name, $.special_variable),

    string: (_) => token(seq('"', repeat(choice(/[^"\\]/, /\\(.|\r|\n)/)), '"')),
    number: ($) => choice($.decimal, $.float),
    decimal: (_) => token(/\d+|0x[0-9a-fA-F]+/),
    float: (_) => token(/(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/),
    boolean: (_) => choice("true", "false"),
    undef: (_) => "undef",

    // A block comment ends at the first `*/`: its body is any run of non-`*`
    // characters and of `*` runs not followed by `/`.
    comment: (_) => token(choice(seq("//", /[^\n]*/), seq("/*", repeat(choice(/[^*]/, /\*+[^*/]/)), /\*+\//))),
  },
});
