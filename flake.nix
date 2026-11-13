{
  description = "Ailu - a desktop audio player (Electron)";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs = { self, nixpkgs, flake-utils, ... }:
    let
      mkAilu = pkgs:
        pkgs.buildNpmPackage rec {
          pname = "ailu";
          version = "0.7.5";
          src = self;

          npmDepsHash = "sha256-XvZfqfQI5zVvS3CtzQiHLnyEOWzSEJIqXssPH2eT7BE=";

          ELECTRON_SKIP_BINARY_DOWNLOAD = "1";
          forceGitDeps = true;
          npmInstallFlags = [ "--omit=dev" ];

          buildPhase = "true";

          installPhase =
            let
              appDir = "$out/share/riff";
              runtimeDeps = pkgs.lib.makeBinPath [ pkgs.yt-dlp pkgs.ffmpeg ];
              desktop = pkgs.makeDesktopItem {
                name = "Ailu";
                desktopName = "Ailu";
                genericName = "Audio Player";
                exec = "ailu";
                icon = "ailu";
                categories = [ "AudioVideo" "Audio" "Player" ];
                startupWMClass = "ailu";
              };
            in
            ''
              runHook preInstall

              mkdir -p ${appDir}
              cp -r src assets package.json node_modules ${appDir}/

              mkdir -p $out/bin
              makeWrapper ${pkgs.electron}/bin/electron $out/bin/riff \
                --add-flags ${appDir}/package.json \
                --prefix PATH : ${runtimeDeps}

              mkdir -p $out/share/applications
              cp ${desktop}/share/applications/*.desktop $out/share/applications/

              mkdir -p $out/share/icons/hicolor/256x256/apps
              cp ${appDir}/assets/icon.png $out/share/icons/hicolor/256x256/apps/riff.png

              runHook postInstall
            '';

          meta = with pkgs.lib; {
            description = "Ailu - audio player made for humans";
            homepage = "https://github.com/rootscripts/riff";
            license = licenses.mit;
            mainProgram = "ailu";
            platforms = platforms.linux ++ platforms.darwin;
          };
        };
    in
    flake-utils.lib.eachDefaultSystem (system:
      let
        pkgs = import nixpkgs { inherit system; };
      in
      {
        packages = {
          default = mkAilu pkgs;
          ailu = mkAilu pkgs;
        };

        devShells.default = pkgs.mkShell {
          packages = with pkgs; [
            nodejs
            python3
            yt-dlp
            ffmpeg
          ];

          shellHook = ''
            echo "Ailu dev shell. Install deps and run with:"
            echo "  npm install && npm start"
          '';
        };
      })
    // {
      overlays.default = final: prev: {
        ailu = mkAilu final;
      };
    };
}
