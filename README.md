# Print Industry SuiteCRM EC2 Migration

This CDK app launches the exported Lightsail SuiteCRM image on EC2.

Source Lightsail instance:

- Instance: `suite_crm_FOrPrintIndustry`
- Region: `eu-central-1`
- Snapshot: `suite-crm-forprintindustry-202605080657`
- Exported AMI: `ami-0bcdd2711348c0a70`

The stack creates:

- EC2 launch template using `ami-0bcdd2711348c0a70`
- One `t3.micro` instance in the default VPC
- Security group for HTTP and HTTPS
- IAM instance profile for AWS Systems Manager Session Manager
- Elastic IP
- Route 53 A records for `system.printindustryandntic.com` and `www.system.printindustryandntic.com`

Deployed resources:

- Stack: `PrintIndustrySuiteCrmEc2Stack`
- Instance: `i-0076b4e596c6c8296`
- Elastic IP: `63.182.100.64`
- Launch template: `lt-049c5e4d8470674db`
- DNS: `system.printindustryandntic.com` and `www.system.printindustryandntic.com` point to `63.182.100.64`
- SSM: instance `i-0076b4e596c6c8296` is online in Systems Manager
- SSH: public port 22 was removed from the CDK security group after SSM came online
- SuiteCRM scheduler: `/etc/cron.d/suitecrm-schedulers` runs `bin/console schedulers:run` every minute as `www-data`
- Swap: `/swapfile` provides 1 GiB swap on the existing root volume
- Apache hardening: `ServerTokens Prod`, `ServerSignature Off`, and `TraceEnable Off`

## Deploy

```powershell
npm.cmd install
npm.cmd run build
npx.cmd cdk deploy --profile daniel45 --region eu-central-1
```
