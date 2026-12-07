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
own site, and a page per package at `catalog/<name>/` with its versions.

```text
hugs.json                    the showcase: contract 1 of Hugs, type brew, its site
Formula/, Casks/             the package files Homebrew installs
catalog/<name>/index.json    the card of a package, with the files it names
history/<name>/<tag>.json    a file per version of a package
```

[brew-action](https://github.com/octomation/brew-action) writes the card and
the file of each version with each release of the project; the card also
links the other OctoLab showcases the project is in. The tap checks its
package files and runs the check of brew-action; [Hugs](https://github.com/octolab/hugs)
checks the records against its contract and builds the site from them. To
build it locally, with `HUGS` a checkout of octolab/hugs:

```bash
HUGS=<path to octolab/hugs> ./Taskfile docs build   # into _site
HUGS=<path to octolab/hugs> ./Taskfile docs serve   # on a free loopback port
```

How the tap works is in [AGENTS.md](AGENTS.md).


<p align="right">made with ❤️ for everyone by <a href="https://www.octolab.org/">OctoLab</a></p>

[social.preview]:   https://cdn.octolab.org/repo/homebrew-tap.png
[preview.config]:   https://socialify.git.ci/octolab/homebrew-tap?description=1&font=Raleway&language=1&name=1&owner=1&pattern=Circuit%20Board&theme=Light
[preview.fallback]: https://socialify.git.ci/octolab/homebrew-tap/image?description=1&font=Raleway&language=1&name=1&owner=1&pattern=Circuit%20Board&theme=Light
