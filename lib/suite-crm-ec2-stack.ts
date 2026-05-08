import * as cdk from 'aws-cdk-lib';
import { CfnOutput, Stack, StackProps } from 'aws-cdk-lib';
import * as cr from 'aws-cdk-lib/custom-resources';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as iam from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';

export class SuiteCrmEc2Stack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    const amiId = this.node.tryGetContext('amiId') as string;
    const hostedZoneId = this.node.tryGetContext('hostedZoneId') as string;
    const hostedZoneName = this.node.tryGetContext('hostedZoneName') as string;
    const previousIp = this.node.tryGetContext('previousIp') as string;
    const domainNames = this.node.tryGetContext('domainNames') as string[];

    if (!amiId || !hostedZoneId || !hostedZoneName || !previousIp || !Array.isArray(domainNames) || domainNames.length === 0) {
      throw new Error('Missing required context: amiId, hostedZoneId, hostedZoneName, previousIp, and domainNames.');
    }

    const vpc = ec2.Vpc.fromLookup(this, 'DefaultVpc', {
      isDefault: true,
    });

    const securityGroup = new ec2.SecurityGroup(this, 'SuiteCrmSecurityGroup', {
      vpc,
      description: 'SuiteCRM web and SSH access',
      allowAllOutbound: true,
    });

    securityGroup.addIngressRule(ec2.Peer.anyIpv4(), ec2.Port.tcp(80), 'HTTP');
    securityGroup.addIngressRule(ec2.Peer.anyIpv4(), ec2.Port.tcp(443), 'HTTPS');

    const instanceRole = new iam.Role(this, 'SuiteCrmInstanceRole', {
      assumedBy: new iam.ServicePrincipal('ec2.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonSSMManagedInstanceCore'),
      ],
    });

    const instanceProfile = new iam.CfnInstanceProfile(this, 'SuiteCrmInstanceProfile', {
      roles: [instanceRole.roleName],
    });

    const launchTemplate = new ec2.CfnLaunchTemplate(this, 'SuiteCrmLaunchTemplate', {
      launchTemplateName: 'suite-crm-forprintindustry-t3-micro',
      launchTemplateData: {
        imageId: amiId,
        instanceType: 't3.micro',
        securityGroupIds: [securityGroup.securityGroupId],
        metadataOptions: {
          httpEndpoint: 'enabled',
          httpTokens: 'required',
        },
        tagSpecifications: [
          {
            resourceType: 'instance',
            tags: [
              { key: 'Name', value: 'suite-crm-forprintindustry-ec2' },
              { key: 'MigratedFrom', value: 'Lightsail:suite_crm_FOrPrintIndustry' },
            ],
          },
          {
            resourceType: 'volume',
            tags: [
              { key: 'Name', value: 'suite-crm-forprintindustry-root' },
            ],
          },
        ],
      },
    });

    const instance = new ec2.CfnInstance(this, 'SuiteCrmInstance', {
      iamInstanceProfile: instanceProfile.ref,
      launchTemplate: {
        launchTemplateId: launchTemplate.ref,
        version: launchTemplate.attrLatestVersionNumber,
      },
      subnetId: vpc.publicSubnets[0].subnetId,
      tags: [
        { key: 'Name', value: 'suite-crm-forprintindustry-ec2' },
        { key: 'MigratedFrom', value: 'Lightsail:suite_crm_FOrPrintIndustry' },
      ],
    });

    const elasticIp = new ec2.CfnEIP(this, 'SuiteCrmElasticIp', {
      domain: 'vpc',
      tags: [
        { key: 'Name', value: 'suite-crm-forprintindustry-eip' },
      ],
    });

    new ec2.CfnEIPAssociation(this, 'SuiteCrmElasticIpAssociation', {
      allocationId: elasticIp.attrAllocationId,
      instanceId: instance.ref,
    });

    for (const domainName of domainNames) {
      const normalizedDomainName = domainName.endsWith('.') ? domainName : `${domainName}.`;
      const recordId = `Record${domainName.replace(/[^A-Za-z0-9]/g, '')}`;

      new cr.AwsCustomResource(this, recordId, {
        onCreate: this.route53ChangeRecordCall(hostedZoneId, normalizedDomainName, elasticIp.ref),
        onUpdate: this.route53ChangeRecordCall(hostedZoneId, normalizedDomainName, elasticIp.ref),
        onDelete: this.route53ChangeRecordCall(hostedZoneId, normalizedDomainName, previousIp),
        policy: cr.AwsCustomResourcePolicy.fromStatements([
          new iam.PolicyStatement({
            actions: ['route53:ChangeResourceRecordSets'],
            resources: [`arn:${cdk.Aws.PARTITION}:route53:::hostedzone/${hostedZoneId}`],
          }),
        ]),
        installLatestAwsSdk: false,
      });
    }

    new CfnOutput(this, 'InstanceId', {
      value: instance.ref,
    });

    new CfnOutput(this, 'ElasticIp', {
      value: elasticIp.ref,
    });

    new CfnOutput(this, 'LaunchTemplateId', {
      value: launchTemplate.ref,
    });
  }

  private route53ChangeRecordCall(hostedZoneId: string, domainName: string, ipAddress: string): cr.AwsSdkCall {
    return {
      service: 'Route53',
      action: 'changeResourceRecordSets',
      parameters: {
        HostedZoneId: hostedZoneId,
        ChangeBatch: {
          Changes: [
            {
              Action: 'UPSERT',
              ResourceRecordSet: {
                Name: domainName,
                Type: 'A',
                TTL: 60,
                ResourceRecords: [{ Value: ipAddress }],
              },
            },
          ],
        },
      },
      physicalResourceId: cr.PhysicalResourceId.of(`${domainName}-A`),
    };
  }
}
