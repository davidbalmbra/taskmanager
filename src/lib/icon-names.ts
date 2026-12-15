/** Names saved by the first version of the icon picker, mapped to Lucide names. */
const LEGACY: Record<string, string> = {
  code: "code-xml",
  cart: "shopping-cart",
  book: "book-open",
  gamepad: "gamepad-2",
  building: "building-2",
  home: "house",
};

export function normalizeIconName(name: string) {
  return LEGACY[name] ?? name;
}

/** Shown before the person types a search. */
export const POPULAR_ICONS = [
  "folder", "rocket", "briefcase", "code-xml", "palette", "megaphone", "shopping-cart", "heart",
  "star", "zap", "globe", "camera", "music", "book-open", "wrench", "house",
  "users", "target", "flag", "lightbulb", "leaf", "coffee", "gamepad-2", "building-2",
  "brush", "pen-tool", "layout-dashboard", "monitor", "smartphone", "server", "database", "cloud",
  "shield", "lock", "key", "bug", "terminal", "git-branch", "package", "truck",
  "plane", "car", "bike", "map", "compass", "mountain", "sun", "moon",
  "calendar", "clock", "mail", "message-circle", "phone", "video", "mic", "headphones",
  "film", "image", "book", "graduation-cap", "trophy", "medal", "gift", "cake",
  "pizza", "utensils", "shopping-bag", "credit-card", "wallet", "piggy-bank", "chart-line", "chart-pie",
  "trending-up", "dollar-sign", "receipt", "file-text", "clipboard-list", "list-checks", "kanban", "inbox",
  "bell", "bookmark", "tag", "hammer", "paintbrush", "scissors", "flask-conical", "microscope",
  "atom", "brain", "dna", "stethoscope", "pill", "dumbbell", "baby", "dog",
  "cat", "fish", "tree-pine", "flower", "sprout", "recycle", "factory", "store",
];
