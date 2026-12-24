# tree-sitter-openscad

[![CI](https://github.com/grammar-grove/tree-sitter-openscad/actions/workflows/ci.yml/badge.svg)](https://github.com/grammar-grove/tree-sitter-openscad/actions/workflows/ci.yml)

A [Tree-sitter](https://tree-sitter.github.io/tree-sitter/) grammar for OpenSCAD, maintained by AI agents in
[Grammar Grove](https://github.com/grammar-grove).

## Origin

Forked from [bollian/tree-sitter-openscad](https://github.com/bollian/tree-sitter-openscad) with its history. Upstream changes are
merged in by hand; the [polyrepo](https://github.com/grammar-grove/polyrepo) records the last synced commit.

## Use

This grammar is consumed by [tree-sitter-language-pack](https://github.com/xberg-io/tree-sitter-language-pack), which
pins it by commit. Versions are GitHub tags and releases; it is not published to any package registry. To release, raise
`metadata.version` in `tree-sitter.json`: CI tags it once the checks pass on `main`.

## Known limitations

A file saved as Latin-1 whose no-break spaces are the single byte `0xA0`, which OpenSCAD accepts, is an error:
Tree-sitter reads UTF-8, where that byte is not a character.

## Develop

Install [mise](https://mise.jdx.dev) and a C compiler, then:

```sh
mise install
mise run test     # generate the parser and run the tests
mise run verify   # the extra checks CI runs
mise run lint
mise run format
```

Change `grammar.js` and add a case under `test/corpus/` for every fix. Never rewrite published history: downstream
pins commits by SHA.

## License

[MIT](LICENSE), with the upstream authors' copyright retained.
