# Updating dependencies

Dependabot updates npm packages and GitHub Actions.
It doesn't update the Node version, so update it by hand:

1. Change the version in `.nvmrc` and `engines.node` in `package.json`.
1. Run `./build-and-test`.
