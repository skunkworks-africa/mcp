import { PublicClientApplication } from '@azure/msal-browser';

const $ = id => document.getElementById(id);
let client, account, settings, refreshSequence = 0, activeController;
function notice(message, error = false) { $('notice').textContent = message; $('notice').className = `notice${error ? ' error' : ''}`; }
function panelState(id, message, error = false) {
  const element = $(id); element.textContent = message; element.className = `small${error ? ' error-text' : ''}`;
}
function rows(container, items, label, value, empty = 'No records returned.') {
  container.replaceChildren();
  if (!items?.length) { const p = document.createElement('p'); p.className = 'small'; p.textContent = empty; container.append(p); return; }
  const list = document.createElement('ul');
  for (const item of items) {
    const row = document.createElement('li'); row.className = 'row';
    const name = document.createElement('span'); name.textContent = label(item);
    const detail = document.createElement('strong'); detail.textContent = value(item);
    row.append(name, detail); list.append(row);
  }
  container.append(list);
}
async function token() {
  try { return (await client.acquireTokenSilent({ account, scopes: [settings.scope] })).accessToken; }
  catch { return (await client.acquireTokenPopup({ account, scopes: [settings.scope], redirectUri: settings.redirectUri })).accessToken; }
}
async function get(path, signal) {
  const response = await fetch(path, { headers: { Authorization: `Bearer ${await token()}` }, cache: 'no-store', signal });
  if (!response.ok) throw new Error(response.status === 403 ? 'Your account is not approved for this dashboard.' : 'The dashboard could not load this data.');
  return response.json();
}
async function refresh() {
  const id = $('tenant').value;
  if (!id) return;
  const sequence = ++refreshSequence;
  activeController?.abort(); activeController = new AbortController();
  $('refresh').disabled = true; notice(`Loading live data for ${$('tenant').selectedOptions[0]?.textContent || 'the selected tenant'}…`);
  panelState('services-state', 'Loading service health…'); panelState('licences-state', 'Loading licence capacity…');
  $('services').replaceChildren(); $('licences').replaceChildren();
  try {
    const data = await get(`/dashboard/api/tenant/${encodeURIComponent(id)}/summary`, activeController.signal);
    if (sequence !== refreshSequence || id !== $('tenant').value) return;
    const healthOk = data.health?.status === 'ok';
    const licencesOk = data.licences?.status === 'ok';
    panelState('services-state', healthOk ? 'Live provider data' : 'Service health is currently unavailable.', !healthOk);
    panelState('licences-state', licencesOk ? 'Live provider data' : 'Licence data is currently unavailable.', !licencesOk);
    rows($('services'), healthOk ? data.health.items : [], x => x.service || x.id || 'Service', x => x.status || 'Unknown', 'No service-health records returned.');
    const licences = data.licences?.status === 'ok' ? data.licences.items : [];
    rows($('licences'), licences, x => x.skuPartNumber || 'SKU', x => {
      const suspended = Number(x.prepaidUnits?.suspended ?? 0);
      return `${x.consumedUnits ?? '—'} assigned · ${x.prepaidUnits?.enabled ?? '—'} enabled${suspended ? ` · ${suspended} suspended` : ''}${x.capabilityStatus && x.capabilityStatus !== 'Enabled' ? ` · ${x.capabilityStatus}` : ''}`;
    });
    $('updated').textContent = `Provider snapshot: ${data.health?.fetchedAt || data.licences?.fetchedAt || 'time unavailable'}`;
    const suspendedSkus = licences.filter(x => Number(x.prepaidUnits?.suspended ?? 0) > 0 || x.capabilityStatus === 'Suspended').length;
    notice(suspendedSkus ? `Live read complete. ${suspendedSkus} licence SKU${suspendedSkus === 1 ? ' is' : 's are'} suspended.` :
      healthOk && licencesOk ? 'Live read complete.' : 'Some provider data is unavailable; no empty result is implied.',
      suspendedSkus > 0 || !(healthOk && licencesOk));
  } catch (error) {
    if (error.name !== 'AbortError' && sequence === refreshSequence) {
      panelState('services-state', 'Could not load service health.', true); panelState('licences-state', 'Could not load licence capacity.', true);
      notice(error.message, true);
    }
  } finally { if (sequence === refreshSequence) $('refresh').disabled = false; }
}
async function signIn() {
  $('signin').disabled = true;
  try {
    const result = await client.loginPopup({ scopes: [settings.scope], redirectUri: settings.redirectUri, prompt: 'select_account' });
    account = result.account;
    const data = await get('/dashboard/api/tenants');
    $('tenant').replaceChildren();
    for (const tenant of data.tenants || []) {
      const option = document.createElement('option'); option.value = tenant.id; option.textContent = tenant.name;
      $('tenant').append(option);
    }
    if (!$('tenant').options.length) { notice('Your account has no approved tenants.', true); return; }
    $('entry').hidden = true; $('workspace').hidden = false; $('signout').hidden = false;
    await refresh();
  } catch (error) { notice(error.message || 'Sign-in was cancelled or access was denied.', true); }
  finally { $('signin').disabled = false; }
}
async function main() {
  try {
    const response = await fetch('/dashboard/config.json', { cache: 'no-store' });
    settings = await response.json();
    if (!settings.enabled) { notice('Dashboard sign-in is awaiting an approved Microsoft app registration.'); return; }
    client = new PublicClientApplication({
      auth: { clientId: settings.clientId, authority: `https://login.microsoftonline.com/${settings.tenantId}`, redirectUri: settings.redirectUri },
      cache: { cacheLocation: 'memoryStorage' }
    });
    await client.initialize();
    $('entry').hidden = false; notice('Sign in to see your approved tenants.');
    $('signin').addEventListener('click', signIn);
    $('refresh').addEventListener('click', refresh);
    $('tenant').addEventListener('change', refresh);
    $('signout').addEventListener('click', async () => {
      try { await client.logoutPopup({ account, postLogoutRedirectUri: settings.redirectUri }); }
      finally { refreshSequence++; activeController?.abort(); account = undefined; $('services').replaceChildren(); $('licences').replaceChildren(); $('workspace').hidden = true; $('signout').hidden = true; $('entry').hidden = false; notice('Signed out.'); }
    });
  } catch (error) { console.error('Dashboard setup failed', error); notice('Dashboard setup could not load.', true); }
}
main();
