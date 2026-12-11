{ fetchNpmDeps, src }:
# One pinned npm cache for both the release package and Nix-managed development
# modules. Update this hash when npm manifest/install metadata changes; no network access
# is needed when installing packages from the completed cache derivation.
fetchNpmDeps {
  inherit src;
  hash = "sha256-N+dN7XHY+fi7tKc+MCS1DTB3f+UgX7uGYNsjzweTmzM=";
  fetcherVersion = 2;
}
