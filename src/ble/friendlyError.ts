// Piano Professor — Bluetooth problems in words a learner can act on.
//
// The Bluetooth library reports things like "BleError: Device is not authorized
// to use BluetoothLE". Each message here says what happened and what to do.
export function friendlyBleError(raw?: string, onComputer = false): string {
  const m = (raw ?? '').toLowerCase();
  if (onComputer) return friendlyBrowserError(m);
  if (/permission|unauthori[sz]ed|not authori[sz]ed/.test(m)) {
    return "Piano Professor isn't allowed to use Bluetooth. Turn it on for this app in your phone's settings, then try again.";
  }
  if (/powered ?off|is off|turn(ed)? (it )?on bluetooth|turn on bluetooth|bluetooth.*(off|disabled)/.test(m)) {
    return 'Bluetooth is off. Turn it on, then try again.';
  }
  if (/unsupported/.test(m)) return "This device doesn't have Bluetooth, so it can't use the light strip.";
  if (/lost|disconnect/.test(m)) return 'The light strip dropped the connection. Move closer, check its power, and try again.';
  return "We couldn't find your light strip. Check it has power and is within a few steps of your phone, then try again.";
}

/** The same, for the browser version on a computer. */
function friendlyBrowserError(m: string): string {
  if (/browser has no bluetooth/.test(m)) return "This browser can't talk to your light strip. Open this page in Chrome or Edge on your computer.";
  if (/software installed/.test(m)) return 'Your light strip needs its software installed first. You can do that in the phone app.';
  if (/user gesture/.test(m)) return 'Press the button again and your browser will list the light strips nearby.';
  if (/adapter|globally disabled|is off/.test(m)) return 'Bluetooth is off on this computer. Turn it on, then try again.';
  if (/permission|denied|blocked/.test(m)) return "Your browser isn't allowed to use Bluetooth. Allow it in your computer's privacy settings, then try again.";
  if (/lost|disconnect|gatt|failed/.test(m)) return 'The light strip dropped the connection. Check its power and that no phone is using it, then try again.';
  return 'No light strip was picked. Its name starts with Piano-Prof. If it is not in the list, check that it has power and is close by.';
}
