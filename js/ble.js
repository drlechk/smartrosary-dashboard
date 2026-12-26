import {routedServer} from './dashboard-wifi.js';
import {openUsbDevice} from './dashboard-usb.js';
import { withRetry, readWithRetry, sleep } from './utils.js';
import { makeLogger } from './debug-log.js';

const log = (...args) => {
  try { console.log('[ble]', ...args); } catch {}
};
const dbg = makeLogger('ble');

// UUIDs (unchanged; must match firmware)
export const UUID = {
  AUDIO: '12345678-1234-5678-1234-56789abcde30',
  OTA_SVC:          '12345678-1234-5678-1234-56789abcdef0',
  FS_SVC:           '12345678-1234-5678-1234-56789abcf000',
  FS_HIST_SVC:      '12345678-1234-5678-1234-56789abcf100',
  INTENTIONS_BIN:   '12345678-1234-5678-1234-56789abcde10',
  INFO_STATS:       'b8a7a0e2-1a5d-4c1e-9d93-2c9e2b9e1001',
  INFO_SETTINGS:    'b8a7a0e2-1a5d-4c1e-9d93-2c9e2b9e1002',
  INFO_CTRL:        'b8a7a0e2-1a5d-4c1e-9d93-2c9e2b9e10ff',
  INFO_PARTS:       'b8a7a0e2-1a5d-4c1e-9d93-2c9e2b9e1003',
  INFO_INTENTIONS:  'b8a7a0e2-1a5d-4c1e-9d93-2c9e2b9e1010',
  INFO_INTENT_ENTRY:'b8a7a0e2-1a5d-4c1e-9d93-2c9e2b9e1011',
  INFO_UI:          'b8a7a0e2-1a5d-4c1e-9d93-2c9e2b9e1012',
  APP_PAIRING:      'b8a7a0e2-1a5d-4c1e-9d93-2c9e2b9e10fe',
  TOUCH_CHAR:       '12345678-1234-5678-1234-56789abcdea1',
  KEYS_CHAR:        '12345678-1234-5678-1234-56789abcdea2',
  STATUS:           '12345678-1234-5678-1234-56789abcdef2',
};

const UI_CTRL_JSON = 0x70;

function uiRequest(command, args) {
  const text = JSON.stringify({ cmd: command, ...args });
  return new Uint8Array([UI_CTRL_JSON, ...new TextEncoder().encode(text)]);
}
const APP_PAIR = 0x01;
const APP_DELETE_SLOT = 0x03;
const APP_LIST_SLOTS = 0x04;
const APP_CHECK_PAIR = 0x05;
const APP_DENIED = 0xA0;
const APP_PAIR_OK = 0xA1;
const APP_SLOT_DELETED = 0xA3;
const APP_CURRENT_PROTECTED = 0xA4;
const APP_SLOT_LIST = 0xA5;
const APP_INVALID = 0xE0;

export class BleClient extends EventTarget {
  constructor() {
    super();
    this.device = null;
    this.server = null;
    this.service = null;

    this.chStats = null;
    this.chSettings = null;
    this.chCtrl = null;
    this.chParts = null;
    this.chIntentions = null;
    this.chIntentEntry = null;
    this.chIntentionsBin = null;
    this.chUi = null;
    this.chAppPairing = null;
    this.statusChar = null;

    this.touchChar = null;
    this.keysChar = null;
    this.rssi = null;

    this.readyFlag = true;
    this.consentOk = false;
  }

  async connect(onPhase = () => {}, transport='bluetooth') {
    this.consentOk = false;
    let dev;
    if (transport==='usb') {
      dev=await openUsbDevice(UUID);
    } else {
      if (!navigator.bluetooth) throw new Error('Web Bluetooth not available');

      try {
        log('requestDevice with services filter', { service: UUID.OTA_SVC });
        dbg.log('requestDevice', { mode: 'filter', service: UUID.OTA_SVC });
        dev = await navigator.bluetooth.requestDevice({
          // Some adapters expose the advertised name before the service list.
          // The selected device still has to provide OTA_SVC and pass HELLO.
          filters: [{ services: [UUID.OTA_SVC] }, { namePrefix: 'rosary-' }],
          optionalServices: [UUID.OTA_SVC, UUID.FS_SVC, UUID.FS_HIST_SVC],
        });
      } catch (error) {
        if (error?.name === 'NotFoundError') throw error;
        log('requestDevice fallback acceptAllDevices');
        dbg.log('requestDevice', { mode: 'acceptAllDevices' });
        dev = await navigator.bluetooth.requestDevice({
          acceptAllDevices: true,
          optionalServices: [UUID.OTA_SVC, UUID.FS_SVC, UUID.FS_HIST_SVC],
        });
        if (!dev.name || !dev.name.toLowerCase().startsWith('rosary')) {
          throw new Error('Please pick your Rosary device.');
        }
      }
    }

    this.device?.removeEventListener('gattserverdisconnected', this.onGattDisconnect);
    this.device = dev;
    this.onGattDisconnect = () => {
      if (this.reconnecting || dev !== this.device || dev.gatt.connected) return;
      dbg.log('gattserverdisconnected', { name: this.device?.name || '', id: this.device?.id || '' });
      this._onDisconnected();
    };
    dev.addEventListener('gattserverdisconnected', this.onGattDisconnect);

    log('Connecting GATT server', { name: dev.name || '', id: dev.id || '' });
    dbg.log('connect', { name: dev.name || '', id: dev.id || '' });
    onPhase('statusConnecting', 5);
    this.server = await dev.gatt.connect();
    if(transport!=='usb') this.server=routedServer(this.server,UUID);
    dbg.log('connected', { connected: !!this.server?.connected });
    onPhase('statusAwaitingConsent', 10);
    await this._helloAndConsent();
    onPhase('statusDeviceConnected', 15);

    // settle for Android
    await sleep(300);

    await this._getAllChars();

    // STATUS pacing
    this.statusChar = await withRetry(() => this.service.getCharacteristic(UUID.STATUS));
    try {
      await this.statusChar.startNotifications();
      log('STATUS characteristic notifications enabled');
      dbg.log('statusNotifications', { ok: true });
    } catch (err) {
      console.warn('[ble] STATUS startNotifications failed', err?.message || err);
      dbg.error('statusNotifications', err, { ok: false });
    }
    this.statusChar.addEventListener('characteristicvaluechanged', (ev) => {
      const v = new Uint8Array(ev.target.value.buffer)[0];
      if (v === 0x01) this.readyFlag = true;  // READY tick from FW
    });

    // optional remote ctrl
    try {
      this.touchChar = await withRetry(() => this.service.getCharacteristic(UUID.TOUCH_CHAR));
      log('TOUCH characteristic ready');
    } catch (err) {
      this.touchChar = null;
      log('TOUCH characteristic missing', err?.message || err);
    }
    try {
      this.keysChar  = await withRetry(() => this.service.getCharacteristic(UUID.KEYS_CHAR));
      log('KEYS characteristic ready');
    } catch (err) {
      this.keysChar  = null;
      log('KEYS characteristic missing', err?.message || err);
    }

    this.dispatchEvent(new CustomEvent('connected', {
      detail: {
        deviceName: this.device?.name || '',
        touch: !!this.touchChar, keys: !!this.keysChar, consent: this.consentOk
      }
    }));
    this._startRssiWatch();
  }

  async _helloAndConsent() {
    const svc  = await this.server.getPrimaryService(UUID.OTA_SVC);
    log('OTA service acquired for consent handshake');
    dbg.log('hello:svc', { uuid: UUID.OTA_SVC });
    const ctrl = await svc.getCharacteristic(UUID.INFO_CTRL);
    const stat = await svc.getCharacteristic(UUID.STATUS);

    await stat.startNotifications();
    log('STATUS notifications started (consent flow)');
    dbg.log('hello:statusNotifications', { ok: true });

    const ok = await new Promise((resolve, reject) => {
      const finish = (result, error) => {
        clearTimeout(timeout);
        stat.removeEventListener('characteristicvaluechanged', onStatus);
        this.removeEventListener('disconnected', lost);
        if (error) reject(error);
        else resolve(result);
      };
      const lost = () => finish(false);
      const onStatus = ev => {
        const value = ev.target.value.getUint8(0);
        if (value === 0xA1 || value === 0xA0) finish(value === 0xA1);
      };
      const timeout = setTimeout(lost, 25000);
      this.addEventListener('disconnected', lost);
      stat.addEventListener('characteristicvaluechanged', onStatus);
      ctrl.writeValue(Uint8Array.of(0x41)).catch(error => finish(false, error));
    });

    log('Consent status', ok ? 'granted' : 'denied or timeout');
    dbg.log('hello:result', { ok });
    if (!ok) throw new DOMException('Device denied consent or timed out.', 'NotAllowedError');
    this.consentOk = true;
  }

  async _getAllChars() {
    log('Binding OTA service characteristics');
    this.service    = await withRetry(() => this.server.getPrimaryService(UUID.OTA_SVC));
    this.chSettings = await withRetry(() => this.service.getCharacteristic(UUID.INFO_SETTINGS));
    this.chStats    = await withRetry(() => this.service.getCharacteristic(UUID.INFO_STATS));
    this.chCtrl     = await withRetry(() => this.service.getCharacteristic(UUID.INFO_CTRL));
    log('Core info characteristics ready', {
      settings: !!this.chSettings,
      stats: !!this.chStats,
      ctrl: !!this.chCtrl,
    });
    try {
      this.chParts = await withRetry(() => this.service.getCharacteristic(UUID.INFO_PARTS));
      log('INFO_PARTS characteristic ready');
    } catch (err) {
      this.chParts = null;
      log('INFO_PARTS characteristic missing', err?.message || err);
    }
    try {
      this.chIntentions = await withRetry(() => this.service.getCharacteristic(UUID.INFO_INTENTIONS));
      log('INFO_INTENTIONS characteristic ready');
    } catch (err) {
      this.chIntentions = null;
      log('INFO_INTENTIONS characteristic missing', err?.message || err);
    }
    try {
      this.chIntentEntry = await withRetry(() => this.service.getCharacteristic(UUID.INFO_INTENT_ENTRY));
      log('INFO_INTENT_ENTRY characteristic ready');
    } catch (err) {
      this.chIntentEntry = null;
      log('INFO_INTENT_ENTRY characteristic missing', err?.message || err);
    }
    try {
      this.chIntentionsBin = await withRetry(() => this.service.getCharacteristic(UUID.INTENTIONS_BIN));
      log('INTENTIONS_BIN characteristic ready');
    } catch (err) {
      this.chIntentionsBin = null;
      log('INTENTIONS_BIN characteristic missing', err?.message || err);
    }
    try {
      this.chUi = await withRetry(() => this.service.getCharacteristic(UUID.INFO_UI));
      log('INFO_UI characteristic ready');
    } catch (err) {
      this.chUi = null;
      log('INFO_UI characteristic missing', err?.message || err);
    }
    try {
      this.chAppPairing = await withRetry(() => this.service.getCharacteristic(UUID.APP_PAIRING));
      log('APP_PAIRING characteristic ready');
    } catch (err) {
      this.chAppPairing = null;
      log('APP_PAIRING characteristic missing', err?.message || err);
    }
  }

  async reacquire() {
    log('Reacquiring OTA characteristics');
    dbg.log('reacquire', {});
    await sleep(200);
    await this._getAllChars();
  }

  async robustRead(ch) {
    try { return await readWithRetry(ch); }
    catch (e1) {
      dbg.error('robustRead:read1', e1);
      if (this.device?.transport==='usb' || this.server?.wifi) throw e1;
      await this.reacquire();
      try { return await readWithRetry(ch); }
      catch (e2) {
        dbg.error('robustRead:read2', e2);
        this.reconnecting = true;
        try {
          if (this.device?.gatt?.connected) this.device.gatt.disconnect();
          await sleep(250);
          dbg.log('robustRead:reconnect', {});
          this.server = routedServer(await this.device.gatt.connect(),UUID);
        } finally {
          this.reconnecting = false;
          if (!this.device?.gatt?.connected) this._onDisconnected();
        }
        await sleep(300);
        await this._getAllChars();
        return await readWithRetry(ch);
      }
    }
  }

  async waitReady(timeoutMs = 4000) {
    const start = Date.now();
    while (!this.readyFlag) {
      if (Date.now() - start > timeoutMs) {
        const err = new Error('BLE pacing timeout');
        dbg.error('waitReady:timeout', err, { timeoutMs });
        throw err;
      }
      await sleep(30);
    }
    this.readyFlag = false; // consume a permit
  }

  async disconnect() {
    try {
      if (this.device && this.device.gatt.connected) {
        log('Disconnecting GATT', { name: this.device.name || '', id: this.device.id || '' });
        dbg.log('disconnect', { name: this.device?.name || '', id: this.device?.id || '' });
        await this.device.gatt.disconnect();
      }
    }
    finally { this._onDisconnected(); }
  }

  // Keep the subscription bound to this pair of characteristics, even after reconnect.
  watchUiState(onState, busy) {
    const { chUi, chCtrl, device } = this;
    if (!chUi || !chCtrl) return null;
    let stopped = false, pending = false, tracing = false, needRead = false;
    let nextSnapshot = 0, lastPayload;
    const connected = () => device?.gatt?.connected && this.chUi === chUi && this.consentOk;
    const trace = enabled => chCtrl.writeValue(uiRequest('trace.set', { enabled }));

    function receive(value, notification) {
      if (stopped || !connected()) return;
      let message;
      try {
        if (value === lastPayload) return; // readValue can also fire a notification.
        lastPayload = value;
        message = JSON.parse(new TextDecoder().decode(value).split('\0')[0]);
      } catch {
        // A notification can be shorter than the full characteristic at small MTUs.
        needRead = notification;
        return;
      }
      if (!message?.ok || !Number.isInteger(message.state?.flags?.bead_index)) return;
      needRead = false;
      nextSnapshot = Date.now() + 2500;
      onState(message.state);
    }

    const onValue = event => receive(event.target.value, true);
    async function tick() {
      if (pending || stopped || !connected() || busy()) return;
      pending = true;
      try {
        if (!tracing) {
          await chUi.startNotifications();
          if (stopped || !connected()) return;
          chUi.addEventListener('characteristicvaluechanged', onValue);
          await trace(true);
          tracing = true;
          if (stopped || !connected()) return;
        }
        if (needRead) {
          needRead = false;
          const value = await chUi.readValue();
          receive(value, false);
          needRead = false;
        } else if (Date.now() >= nextSnapshot) {
          nextSnapshot = Date.now() + 1200;
          needRead = true; // Also cover missing notifications.
          await chCtrl.writeValue(uiRequest('state.get'));
        }
      } catch {
        // A transfer can take priority. Retry once the connection is idle.
      } finally {
        pending = false;
        if (stopped && tracing && connected()) trace(false).catch(() => {});
      }
    }

    const timer = setInterval(tick, 300);
    tick();
    return () => {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
      chUi.removeEventListener('characteristicvaluechanged', onValue);
      if (!pending && tracing && connected()) trace(false).catch(() => {});
    };
  }

  async requestUiCommand(command, args = {}) {
    if (!this.chUi || !this.chCtrl) throw new Error('Firmware UI command channel unavailable.');
    // A browser may refuse another subscription on an active characteristic.
    // The response is also readable directly, including long ATT replies.
    const ui=this.chUi, control=this.chCtrl;
    try {
      if (this.mediaSubscription!==ui || command!=='media.file') {
        await ui.startNotifications();
        this.mediaSubscription=ui;
      }
    }
    catch (error) { dbg('Reading UI command response without notifications', error); }
    const request = uiRequest(command, args);
    const decode = (value) => {
      try {
        const text = new TextDecoder().decode(
          value instanceof DataView
            ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
            : new Uint8Array(value.buffer ?? value)
        ).split('\0')[0];
        const parsed = JSON.parse(text);
        if (parsed?.cmd !== command) return null;
        if (command === 'ui.get' && parsed.ok && parsed.widget?.id !== args.id) return null;
        // A delayed notification or long read can belong to the previous page.
        if (parsed.ok && args.page !== undefined && parsed.page !== args.page) return null;
        return parsed;
      } catch {
        return null;
      }
    };

    return await new Promise(async (resolve, reject) => {
      let done = false, writing = true, early;
      const finish = (fn, value) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        ui.removeEventListener('characteristicvaluechanged', onValue);
        fn(value);
      };
      const onValue = (ev) => {
        const parsed = decode(ev.target.value);
        if (parsed && writing) early = parsed;
        else if (parsed) finish(resolve, parsed);
      };
      const timer = setTimeout(() => finish(reject, new Error(`Timed out waiting for firmware command ${command}.`)), command === 'media.file' ? 25000 : 3500);
      ui.addEventListener('characteristicvaluechanged', onValue);
      try {
        if (ui!==this.chUi || control!==this.chCtrl) throw Error('Disconnected');
        await control.writeValue(request);
        writing = false;
        if (early) finish(resolve, early);
        for (let i = 0; i < 20 && !done; i++) {
          await sleep(120);
          if(done || ui!==this.chUi) break;
          try {
            const parsed = decode(await ui.readValue());
            if (parsed) finish(resolve, parsed);
          } catch {}
        }
      } catch (err) {
        finish(reject, err);
      }
    });
  }

  async checkAppPairing(token) {
    const result = await this._writeAppPairingAndWait(new Uint8Array([APP_CHECK_PAIR, ...token]), [APP_PAIR_OK, APP_DENIED, APP_INVALID], 6000);
    return result?.[0] === APP_PAIR_OK;
  }

  async pairDashboardToken(token) {
    const result = await this._writeAppPairingAndWait(new Uint8Array([APP_PAIR, ...token]), [APP_PAIR_OK, APP_DENIED, APP_INVALID], 25000);
    if (result?.[0] !== APP_PAIR_OK) throw new Error('Dashboard pairing was not approved on the rosary, or no pairing slot is free.');
  }

  async readAppPairingSlots(token) {
    const payload = token?.length
      ? new Uint8Array([APP_LIST_SLOTS, ...token])
      : new Uint8Array([APP_LIST_SLOTS]);
    const result = await this._writeAppPairingAndWait(payload, [APP_SLOT_LIST, APP_DENIED, APP_INVALID], 6000);
    if (!result || result[0] !== APP_SLOT_LIST || result.length < 4) return [];
    const count = result[1];
    const slots = [];
    let offset = 4;
    for (let i = 0; i < count && offset + 5 < result.length; i++) {
      const slot = result[offset];
      const fp = (result[offset + 1] | (result[offset + 2] << 8) | (result[offset + 3] << 16) | (result[offset + 4] << 24)) >>> 0;
      const current = result[offset + 5] !== 0;
      slots.push({ slot, fingerprint: fp.toString(16).padStart(8, '0').toUpperCase(), current });
      offset += 6;
    }
    return slots;
  }

  async deleteAppPairingSlot(token, slot) {
    const payload = token?.length
      ? new Uint8Array([APP_DELETE_SLOT, ...token, slot & 0xff])
      : new Uint8Array([APP_DELETE_SLOT, slot & 0xff]);
    const result = await this._writeAppPairingAndWait(payload, [APP_SLOT_DELETED, APP_CURRENT_PROTECTED, APP_DENIED, APP_INVALID], 6000);
    if (result?.[0] === APP_SLOT_DELETED) return true;
    if (result?.[0] === APP_CURRENT_PROTECTED) throw new Error('The current dashboard pairing cannot be deleted here.');
    throw new Error('The rosary did not confirm that the paired app was removed.');
  }

  async _writeAppPairingAndWait(payload, acceptedStatuses, timeoutMs = 6000) {
    if (!this.chAppPairing) throw new Error('Firmware app-pairing management unavailable.');
    await this.chAppPairing.startNotifications();
    return await new Promise(async (resolve, reject) => {
      let done = false;
      const finish = (fn, value) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        this.chAppPairing?.removeEventListener('characteristicvaluechanged', onValue);
        fn(value);
      };
      const onValue = (ev) => {
        const bytes = new Uint8Array(ev.target.value.buffer, ev.target.value.byteOffset, ev.target.value.byteLength);
        if (bytes.length && acceptedStatuses.includes(bytes[0])) finish(resolve, Array.from(bytes));
      };
      const timer = setTimeout(() => finish(reject, new Error('Timed out waiting for app-pairing response.')), timeoutMs);
      this.chAppPairing.addEventListener('characteristicvaluechanged', onValue);
      try {
        await this.chAppPairing.writeValue(payload);
      } catch (err) {
        finish(reject, err);
      }
    });
  }

  async _startRssiWatch() {
    const dev = this.device;
    if (!dev || typeof dev.watchAdvertisements !== 'function') return;
    try {
      dev.addEventListener('advertisementreceived', (event) => {
        if (typeof event.rssi === 'number') {
          this.rssi = event.rssi;
          this.dispatchEvent(new CustomEvent('rssi', { detail: { rssi: this.rssi } }));
        }
      });
      await dev.watchAdvertisements();
    } catch (err) {
      log('RSSI watch unavailable', err?.message || err);
    }
  }

  async requestConsent() {
    log('requestConsent: re-running HELLO handshake');
    this.consentOk = false;
    await this._helloAndConsent();
    try {
      await this._getAllChars();
    } catch (err) {
      log('requestConsent: reacquire chars failed', err?.message || err);
    }
    return this.consentOk;
  }

  _onDisconnected() {
    this.consentOk = false;
    log('GATT disconnected');
    dbg.log('disconnected', {});
    this.dispatchEvent(new CustomEvent('disconnected'));
  }
}
