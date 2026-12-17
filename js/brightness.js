export const isPercent = value => Number.isInteger(value) && value >= 0 && value <= 100;

// Older S3 firmware drops these fields when audio metadata grows too long.
export async function completeBrightness(settings, client, previous) {
  if (!settings || settings.requireConsent) return;
  for (const section of ['display', 'wallpaper']) {
    if (isPercent(settings[section]?.brightness)) continue;
    const id = 'settings.' + section + '.brightness';
    let value;
    if (client?.chUi && client.chCtrl) {
      try {
        const result = await client.requestUiCommand('ui.get', {id});
        if (result?.ok && result.widget?.id === id) value = result.widget.value;
      } catch { /* Older devices may lack this slider. */ }
    }
    if (!isPercent(value) && settings.device && settings.device === previous?.device) {
      value = previous[section]?.brightness;
    }
    if (isPercent(value)) settings[section] = {...settings[section], brightness:value};
  }
}
