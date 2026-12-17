"""Read-only Azure inventory. Never reads secret values, tokens or raw console logs."""
import argparse
from collections import Counter
from datetime import datetime, timezone
import json
import re
import shutil
import subprocess

PATTERN = re.compile(r'/subscriptions/([0-9a-f-]{36})/resourceGroups/([^/]+)/providers/Microsoft.App/containerApps/([^/]+)', re.I)
GUID = re.compile(r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}', re.I)


def inspect(resource_id, expected_tenant, run=None):
    match = PATTERN.fullmatch(resource_id)
    if not match or not GUID.fullmatch(match[1]) or not GUID.fullmatch(expected_tenant):
        raise ValueError('Use the exact existing Container App resource ID and verified directory GUID.')
    subscription, group, app = match.groups()
    if run is None:
        if not shutil.which('az'):
            return {'status': 'blocked', 'reason': 'azure_cli_unavailable'}
        def run(args):
            result = subprocess.run(['az', *args, '--only-show-errors', '--output', 'json'], capture_output=True, text=True, timeout=60)
            if result.returncode:
                raise RuntimeError('Azure read failed; verify the signed-in identity and scoped read permissions.')
            return json.loads(result.stdout)
    account = run(['account', 'show', '--subscription', subscription, '--query', '{id:id,tenantId:tenantId,state:state}'])
    if account.get('id','').lower() != subscription.lower() or account.get('tenantId','').lower() != expected_tenant.lower() or account.get('state') != 'Enabled':
        raise ValueError('Azure subscription/directory does not match the explicitly requested enabled scope.')
    scope = ['--subscription', subscription, '--resource-group', group, '--name', app]
    resource = run(['containerapp', 'show', *scope, '--query', '{id:id,name:name,location:location,identity:identity,environmentId:properties.environmentId,provisioningState:properties.provisioningState,latestRevisionName:properties.latestRevisionName,latestReadyRevisionName:properties.latestReadyRevisionName,ingress:properties.configuration.ingress,images:properties.template.containers[].image}'])
    if resource.get('id','').lower() != resource_id.lower():
        raise ValueError('Returned resource does not match the requested existing Container App.')
    revisions = run(['containerapp', 'revision', 'list', *scope, '--query', '[].{name:name,active:properties.active,healthState:properties.healthState,runningState:properties.runningState,provisioningState:properties.provisioningState,createdTime:properties.createdTime}'])
    auth = run(['containerapp', 'auth', 'show', *scope, '--query', '{platformEnabled:platform.enabled,requireAuthentication:globalValidation.requireAuthentication,unauthenticatedClientAction:globalValidation.unauthenticatedClientAction,entraClientId:identityProviders.azureActiveDirectory.registration.clientId,entraIssuer:identityProviders.azureActiveDirectory.registration.openIdIssuer}'])
    # System event severity counts only: no console payloads or provider response bodies are emitted.
    logs = run(['containerapp', 'logs', 'show', *scope, '--type', 'system', '--tail', '30', '--query', '[].{type:Type}'])
    counts = Counter(row.get('type', 'unknown') for row in logs if isinstance(row,dict)) if isinstance(logs,list) else {'unparsed':1}
    return {'status':'verified_control_plane_read','observedAt':datetime.now(timezone.utc).isoformat(),
            'subscription':account,'resource':resource,'revisions':revisions,'platformAuthentication':auth,
            'systemLogSeverityCounts':dict(counts),'authenticatedMcpOperationsVerified':False,'dataverseVerified':False}


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--resource-id',required=True);parser.add_argument('--tenant-id',required=True)
    args=parser.parse_args()
    try: print(json.dumps(inspect(args.resource_id,args.tenant_id),indent=2))
    except (RuntimeError,ValueError,subprocess.TimeoutExpired):
        print(json.dumps({'status':'blocked','reason':'Scoped Azure read could not be completed; no resource changes were made.'}))
        raise SystemExit(1)
