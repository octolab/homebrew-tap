[![🍻 Homebrew][social.preview]][preview.config]

# 🍻 Homebrew

OctoLab's [Homebrew tap](https://docs.brew.sh/Taps) listing the products
that can be installed using [Homebrew](https://brew.sh/).
<!-- 🍻 Homebrew tap to install OctoLab products. -->

## 🧩 Installation

```bash
brew tap octolab/tap
brew install --formula octolab/tap/<name>   # a command line or a local service
brew install --cask octolab/tap/<name>      # a macOS app
```

Always name the tap: some names here also belong to packages of Homebrew
itself, such as `golangci-lint`. Formulae support macOS and Linux on arm64 and
x86_64; a cask states its own requirements.

As an alternative, you can use [Shell scripts](https://install.octolab.org/) for installation.

## 📦 Catalog

The catalog lives at **[brew.octolab.org](https://brew.octolab.org/)**: what
each package does, the version the tap installs and a link to the project's
own site, and a page per package with its versions. Each package has a
record, `catalog/<name>/index.json`, and a file per version in `history/`,
written by [brew-action](https://github.com/octomation/brew-action) with each
release of the project; the record also carries the links to the other
OctoLab catalogs the project is in. The site is built from those files and
the Formulae and the Cask here. How the tap works is in
[docs/README.md](docs/README.md).


<p align="right">made with ❤️ for everyone by <a href="https://www.octolab.org/">OctoLab</a></p>

[social.preview]:   https://cdn.octolab.org/repo/homebrew-tap.png
[preview.config]:   https://socialify.git.ci/octolab/homebrew-tap?description=1&font=Raleway&language=1&name=1&owner=1&pattern=Circuit%20Board&theme=Light
[preview.fallback]: https://socialify.git.ci/octolab/homebrew-tap/image?description=1&font=Raleway&language=1&name=1&owner=1&pattern=Circuit%20Board&theme=Light
