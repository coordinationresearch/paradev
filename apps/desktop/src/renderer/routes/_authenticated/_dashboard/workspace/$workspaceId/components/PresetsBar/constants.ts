import type { HotkeyId } from "renderer/hotkeys";

// Mirrors the array in renderer/hotkeys/registry.ts; order matches the registry OPEN_PRESET_{n}
// definitions so PRESET_HOTKEY_IDS[i] targets the i-th visible preset.
export const PRESET_HOTKEY_IDS: HotkeyId[] = [
	"OPEN_PRESET_1",
	"OPEN_PRESET_2",
	"OPEN_PRESET_3",
	"OPEN_PRESET_4",
	"OPEN_PRESET_5",
	"OPEN_PRESET_6",
	"OPEN_PRESET_7",
	"OPEN_PRESET_8",
	"OPEN_PRESET_9",
];
