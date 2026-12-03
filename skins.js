const BIRD_THEMES = {
  yellow: { name: "Chim vàng", body: "#f7d51d", highlight: "#fef3c7", wing: "#fffbeb" },
  red: { name: "Chim đỏ", body: "#ef4444", highlight: "#fecaca", wing: "#fee2e2" },
  blue: { name: "Chim xanh", body: "#38bdf8", highlight: "#bae6fd", wing: "#e0f2fe" },
  purple: { name: "Chim tím", body: "#c084fc", highlight: "#f3e8ff", wing: "#faf5ff" },
  aurora: { name: "Chim cực quang", threshold: 10, body: "#2dd4bf", highlight: "#ccfbf1", wing: "#a78bfa", beak: "#fbbf24" },
  pilot: { name: "Phi công", threshold: 19, body: "#fb923c", highlight: "#ffedd5", wing: "#fde68a", hat: "pilot" },
  magician: { name: "Ảo thuật gia", threshold: 25, body: "#e879f9", highlight: "#fae8ff", wing: "#8b5cf6", hat: "magician" },
  eagle: { name: "Đại bàng đầu trắng", threshold: 31, body: "#744122", highlight: "#fff7e8", wing: "#432818", beak: "#f8c642", head: "#fff7e8", tail: "#f8f4e8", wingLength: 13, wingAngle: -0.42 },
  hawk: { name: "Diều hâu đuôi đỏ", threshold: 37, body: "#88462a", highlight: "#f3d2a3", wing: "#623922", beak: "#edba56", head: "#aa6740", tail: "#dd633a", wingLength: 12, wingAngle: -0.18, barring: "#c48a5d" },
  falcon: { name: "Chim ưng Peregrine", threshold: 43, body: "#526780", highlight: "#ebdec7", wing: "#263e58", beak: "#e7b644", head: "#26374d", tail: "#617c9a", wingLength: 15, wingAngle: -0.62, barring: "#93a4b5", cheek: "#26374d" },
};

const PIPE_THEMES = {
  classic: { name: "Cột xanh cổ điển", body: "#73bf2e", highlight: "#9ce659", shade: "#558c22", rim: "#543847" },
  copper: { name: "Cột đồng", threshold: 5, body: "#b4532b", highlight: "#ffba82", shade: "#78321e", rim: "#49231e" },
  glacier: { name: "Băng xanh", threshold: 17, body: "#449fc3", highlight: "#ccf5ff", shade: "#216391", rim: "#184563", pattern: "facets" },
  obsidian: { name: "Hắc diện thạch", threshold: 23, body: "#403755", highlight: "#877ba5", shade: "#2b253b", rim: "#171125", pattern: "facets" },
  bamboo: { name: "Ống tre", threshold: 29, body: "#769343", highlight: "#c5d686", shade: "#415d36", rim: "#35462a", pattern: "bands" },
  candy: { name: "Kẹo sọc", threshold: 35, body: "#d75288", highlight: "#ffe4ef", shade: "#a13264", rim: "#6d2446", pattern: "stripes" },
  steel: { name: "Thép tán đinh", threshold: 41, body: "#717e91", highlight: "#d7e0ec", shade: "#49566a", rim: "#293649", pattern: "rivets" },
  circuit: { name: "Mạch neon", threshold: 47, body: "#183e46", highlight: "#69f7ca", shade: "#0e2934", rim: "#162734", pattern: "circuit" },
  marble: { name: "Cẩm thạch", threshold: 53, body: "#d9dda9", highlight: "#faf6df", shade: "#799481", rim: "#485950", pattern: "facets" },
  magma: { name: "Dung nham", threshold: 59, body: "#493039", highlight: "#ffab55", shade: "#2b232c", rim: "#2f1920", pattern: "circuit" },
};

const CLASSIC_SCENERY = {
  day: {
    sky: "#4ec0ca", cloud: "#eefafc", cloudShade: "#d4f1f4",
    city: "#a3e4d7", windows: "#82d3c5", bushes: "#73bf2e", bushTop: "#8ae03d",
  },
  night: {
    sky: "#0f2c3f", cloud: "#1b445e", cloudShade: "#16394f",
    city: "#14374c", windows: "#facc15", bushes: "#1c5d49", bushTop: "#24745c", stars: "#e2e8f0",
  },
};

const BACKGROUND_THEMES = {
  auto: { name: "Ngày và đêm" },
  violet: {
    name: "Bầu trời tím", threshold: 15, sky: "#302658", cloud: "#7563a8", cloudShade: "#50427e",
    city: "#392d68", windows: "#f9a8d4", bushes: "#463579", bushTop: "#6f50a7", stars: "#fdf4ff", moon: "#fde3ff",
  },
  sunrise: {
    name: "Bình minh", threshold: 21, sky: "#c380a5", horizon: "#ffd89e", cloud: "#ffeed4", cloudShade: "#e8a6a0",
    city: "#92728c", windows: "#f7d99a", bushes: "#635e6c", bushTop: "#837e83", sun: "#fff1b0", landscape: "hills",
  },
  sunset: {
    name: "Hoàng hôn", threshold: 27, sky: "#783766", horizon: "#ff9f69", cloud: "#fbc097", cloudShade: "#bf757d",
    city: "#583755", windows: "#fbd6a0", bushes: "#462f49", bushTop: "#744d64", sun: "#ffe293",
  },
  ocean: {
    name: "Chân trời biển", threshold: 33, sky: "#3486ad", horizon: "#a8efe5", cloud: "#e2fbf3", cloudShade: "#9cd9de",
    city: "#337383", windows: "#8adad2", bushes: "#1f576e", bushTop: "#2e7489", sun: "#fff6c9", landscape: "waves",
  },
  forest: {
    name: "Rừng sương", threshold: 39, sky: "#4e756b", horizon: "#cae8c8", cloud: "#daefdf", cloudShade: "#96b9a0",
    city: "#46785f", windows: "#75a28b", bushes: "#28483f", bushTop: "#416652", landscape: "forest",
  },
  snow: {
    name: "Núi tuyết", threshold: 45, sky: "#719bbc", horizon: "#d7ecf8", cloud: "#f5fbff", cloudShade: "#b0cddd",
    city: "#718fac", windows: "#d7eff7", bushes: "#637e9c", bushTop: "#c3deef", landscape: "mountains",
  },
  desert: {
    name: "Sa mạc vàng", threshold: 49, sky: "#c88050", horizon: "#ffdfab", cloud: "#ffe8bf", cloudShade: "#e2ac7e",
    city: "#b1734c", windows: "#ebb77e", bushes: "#935637", bushTop: "#bf8656", sun: "#fff1b0", landscape: "hills",
  },
  storm: {
    name: "Mây giông", threshold: 55, sky: "#283348", horizon: "#72849c", cloud: "#55657d", cloudShade: "#35465e",
    city: "#313f55", windows: "#ccd0af", bushes: "#27384d", bushTop: "#40556d", lightning: "#e6eefb",
  },
  nebula: {
    name: "Tinh vân", threshold: 61, sky: "#211741", horizon: "#57448e", cloud: "#7e659b", cloudShade: "#524476",
    city: "#4e427f", windows: "#edc7ff", bushes: "#392b69", bushTop: "#6c59a1", stars: "#fbeafe", moon: "#cfc6ff", landscape: "mountains",
  },
};
