targetScope = 'subscription'

@description('Synthetic cohort identifier used for ownership and teardown.')
param cohort string

@description('Approved Azure region for lab resources.')
param location string = 'southafricanorth'

@description('ISO-8601 expiry timestamp consumed by teardown automation.')
param expiresAt string

resource labResourceGroup 'Microsoft.Resources/resourceGroups@2024-03-01' = {
  name: 'rg-skw-mcp-lab-${cohort}'
  location: location
  tags: {
    environment: 'academy-lab'
    syntheticDataOnly: 'true'
    cohort: cohort
    expiresAt: expiresAt
  }
}

output resourceGroupName string = labResourceGroup.name
