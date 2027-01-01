# brew tap flisk-sh/videos https://github.com/flisk-sh/videos
# brew trust flisk-sh/videos
# brew install --cask flisk-videos
cask "flisk-videos" do
  version :latest
  sha256 :no_check

  url "https://github.com/flisk-sh/videos/releases/latest/download/Flisk-Videos-macOS.dmg"
  name "Flisk Videos"
  desc "Flisk Videos for the Mac"
  homepage "https://github.com/flisk-sh/videos"

  app "Flisk Videos.app"

  # We pay Apple no signing fee: without this the Mac stops the app at its first opening.
  postflight do
    system_command "/usr/bin/xattr", args: ["-dr", "com.apple.quarantine", "#{appdir}/Flisk Videos.app"], sudo: false
  end
end
