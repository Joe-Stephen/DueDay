import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

export async function exportAndShareTextFile(options: {
  filename: string;
  content: string;
  mimeType: string;
}): Promise<string> {
  if (Platform.OS === "web") {
    return "File export sharing is available on Android devices.";
  }

  const file = new File(Paths.cache, options.filename);
  file.create({ overwrite: true });
  await file.write(options.content);

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType: options.mimeType,
      dialogTitle: `Share ${options.filename}`,
    });
    return `Exported ${options.filename}`;
  }

  return `Saved to ${file.uri}`;
}
