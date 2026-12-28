{
  description = "Shows which Megabonk upgrade to take, right beside the offers";
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  outputs = { self, nixpkgs }:
    let pkgs = nixpkgs.legacyPackages.x86_64-linux;
    in {
      packages.x86_64-linux.default = pkgs.buildNpmPackage {
        pname = "bonkwise";
        version = (pkgs.lib.importJSON ./package.json).version;
        src = self;
        npmDeps = pkgs.importNpmLock { npmRoot = ./.; };
        npmConfigHook = pkgs.importNpmLock.npmConfigHook;
        env.ELECTRON_SKIP_BINARY_DOWNLOAD = "1";
        nativeBuildInputs = [ pkgs.makeWrapper pkgs.copyDesktopItems ];
        desktopItems = [ (pkgs.makeDesktopItem { name = "bonkwise"; desktopName = "Bonkwise"; comment = "Shows which Megabonk upgrade to take"; exec = "bonkwise"; icon = "bonkwise"; categories = [ "Game" ]; }) ];
        npmBuildScript = "compile";
        doCheck = true;
        checkPhase = "npm test";
        installPhase = ''
          runHook preInstall
          npm prune --omit=dev --offline --no-audit
          mkdir -p $out/share/bonkwise
          cp -r package.json LICENSE out static node_modules $out/share/bonkwise/
          makeWrapper ${pkgs.electron}/bin/electron $out/bin/bonkwise \
            --add-flags "$out/share/bonkwise --ozone-platform=x11" \
            --prefix LD_LIBRARY_PATH : ${pkgs.lib.makeLibraryPath [ pkgs.stdenv.cc.cc.lib pkgs.libx11 ]}
          install -Dm644 static/icon.png $out/share/icons/hicolor/512x512/apps/bonkwise.png
          runHook postInstall
        '';
        meta = { mainProgram = "bonkwise"; license = pkgs.lib.licenses.gpl3Only; };
      };
    };
}
