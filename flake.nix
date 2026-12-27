{
  description = "Shows which Megabonk upgrade to take, right beside the offers";
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  outputs = { self, nixpkgs }:
    let pkgs = nixpkgs.legacyPackages.x86_64-linux;
    in {
      packages.x86_64-linux.default = pkgs.buildNpmPackage {
        pname = "megabonk-overlay";
        version = (pkgs.lib.importJSON ./package.json).version;
        src = self;
        npmDeps = pkgs.importNpmLock { npmRoot = ./.; };
        npmConfigHook = pkgs.importNpmLock.npmConfigHook;
        env.ELECTRON_SKIP_BINARY_DOWNLOAD = "1";
        nativeBuildInputs = [ pkgs.makeWrapper ];
        dontNpmBuild = true;
        doCheck = true;
        checkPhase = "npm test";
        installPhase = ''
          npm prune --omit=dev --offline --no-audit
          mkdir -p $out/share/megabonk-overlay
          cp -r package.json src node_modules $out/share/megabonk-overlay/
          makeWrapper ${pkgs.electron}/bin/electron $out/bin/megabonk-overlay \
            --add-flags "$out/share/megabonk-overlay --ozone-platform=x11" \
            --prefix LD_LIBRARY_PATH : ${pkgs.lib.makeLibraryPath [ pkgs.stdenv.cc.cc.lib pkgs.libx11 ]}
        '';
        meta.mainProgram = "megabonk-overlay";
      };
    };
}
