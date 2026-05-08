"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SuiteCrmEc2Stack = void 0;
const cdk = require("aws-cdk-lib");
const aws_cdk_lib_1 = require("aws-cdk-lib");
const cr = require("aws-cdk-lib/custom-resources");
const ec2 = require("aws-cdk-lib/aws-ec2");
const iam = require("aws-cdk-lib/aws-iam");
class SuiteCrmEc2Stack extends aws_cdk_lib_1.Stack {
    constructor(scope, id, props) {
        super(scope, id, props);
        const amiId = this.node.tryGetContext('amiId');
        const hostedZoneId = this.node.tryGetContext('hostedZoneId');
        const hostedZoneName = this.node.tryGetContext('hostedZoneName');
        const previousIp = this.node.tryGetContext('previousIp');
        const domainNames = this.node.tryGetContext('domainNames');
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
        new aws_cdk_lib_1.CfnOutput(this, 'InstanceId', {
            value: instance.ref,
        });
        new aws_cdk_lib_1.CfnOutput(this, 'ElasticIp', {
            value: elasticIp.ref,
        });
        new aws_cdk_lib_1.CfnOutput(this, 'LaunchTemplateId', {
            value: launchTemplate.ref,
        });
    }
    route53ChangeRecordCall(hostedZoneId, domainName, ipAddress) {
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
exports.SuiteCrmEc2Stack = SuiteCrmEc2Stack;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoic3VpdGUtY3JtLWVjMi1zdGFjay5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbInN1aXRlLWNybS1lYzItc3RhY2sudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7O0FBQUEsbUNBQW1DO0FBQ25DLDZDQUEyRDtBQUMzRCxtREFBbUQ7QUFDbkQsMkNBQTJDO0FBQzNDLDJDQUEyQztBQUczQyxNQUFhLGdCQUFpQixTQUFRLG1CQUFLO0lBQ3pDLFlBQVksS0FBZ0IsRUFBRSxFQUFVLEVBQUUsS0FBa0I7UUFDMUQsS0FBSyxDQUFDLEtBQUssRUFBRSxFQUFFLEVBQUUsS0FBSyxDQUFDLENBQUM7UUFFeEIsTUFBTSxLQUFLLEdBQUcsSUFBSSxDQUFDLElBQUksQ0FBQyxhQUFhLENBQUMsT0FBTyxDQUFXLENBQUM7UUFDekQsTUFBTSxZQUFZLEdBQUcsSUFBSSxDQUFDLElBQUksQ0FBQyxhQUFhLENBQUMsY0FBYyxDQUFXLENBQUM7UUFDdkUsTUFBTSxjQUFjLEdBQUcsSUFBSSxDQUFDLElBQUksQ0FBQyxhQUFhLENBQUMsZ0JBQWdCLENBQVcsQ0FBQztRQUMzRSxNQUFNLFVBQVUsR0FBRyxJQUFJLENBQUMsSUFBSSxDQUFDLGFBQWEsQ0FBQyxZQUFZLENBQVcsQ0FBQztRQUNuRSxNQUFNLFdBQVcsR0FBRyxJQUFJLENBQUMsSUFBSSxDQUFDLGFBQWEsQ0FBQyxhQUFhLENBQWEsQ0FBQztRQUV2RSxJQUFJLENBQUMsS0FBSyxJQUFJLENBQUMsWUFBWSxJQUFJLENBQUMsY0FBYyxJQUFJLENBQUMsVUFBVSxJQUFJLENBQUMsS0FBSyxDQUFDLE9BQU8sQ0FBQyxXQUFXLENBQUMsSUFBSSxXQUFXLENBQUMsTUFBTSxLQUFLLENBQUMsRUFBRSxDQUFDO1lBQ3pILE1BQU0sSUFBSSxLQUFLLENBQUMsNkZBQTZGLENBQUMsQ0FBQztRQUNqSCxDQUFDO1FBRUQsTUFBTSxHQUFHLEdBQUcsR0FBRyxDQUFDLEdBQUcsQ0FBQyxVQUFVLENBQUMsSUFBSSxFQUFFLFlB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bSAnYXdzLWNkay1saWInO1xuaW1wb3J0IHsgQ2ZuT3V0cHV0LCBTdGFjaywgU3RhY2tQcm9wcyB9IGZyb20gJ2F3cy1jZGstbGliJztcbmltcG9ydCAqIGFzIGNyIGZyb20gJ2F3cy1jZGstbGliL2N1c3RvbS1yZXNvdXJjZXMnO1xuaW1wb3J0ICogYXMgZWMyIGZyb20gJ2F3cy1jZGstbGliL2F3cy1lYzInO1xuaW1wb3J0ICogYXMgaWFtIGZyb20gJ2F3cy1jZGstbGliL2F3cy1pYW0nO1xuaW1wb3J0IHsgQ29uc3RydWN0IH0gZnJvbSAnY29uc3RydWN0cyc7XG5cbmV4cG9ydCBjbGFzcyBTdWl0ZUNybUVjMlN0YWNrIGV4dGVuZHMgU3RhY2sge1xuICBjb25zdHJ1Y3RvcihzY29wZTogQ29uc3RydWN0LCBpZDogc3RyaW5nLCBwcm9wcz86IFN0YWNrUHJvcHMpIHtcbiAgICBzdXBlcihzY29wZSwgaWQsIHByb3BzKTtcblxuICAgIGNvbnN0IGFtaUlkID0gdGhpcy5ub2RlLnRyeUdldENvbnRleHQoJ2FtaUlkJykgYXMgc3RyaW5nO1xuICAgIGNvbnN0IGhvc3RlZFpvbmVJZCA9IHRoaXMubm9kZS50cnlHZXRDb250ZXh0KCdob3N0ZWRab25lSWQnKSBhcyBzdHJpbmc7XG4gICAgY29uc3QgaG9zdGVkWm9uZU5hbWUgPSB0aGlzLm5vZGUudHJ5R2V0Q29udGV4dCgnaG9zdGVkWm9uZU5hbWUnKSBhcyBzdHJpbmc7XG4gICAgY29uc3QgcHJldmlvdXNJcCA9IHRoaXMubm9kZS50cnlHZXRDb250ZXh0KCdwcmV2aW91c0lwJykgYXMgc3RyaW5nO1xuICAgIGNvbnN0IGRvbWFpbk5hbWVzID0gdGhpcy5ub2RlLnRyeUdldENvbnRleHQoJ2RvbWFpbk5hbWVzJykgYXMgc3RyaW5nW107XG5cbiAgICBpZiAoIWFtaUlkIHx8ICFob3N0ZWRab25lSWQgfHwgIWhvc3RlZFpvbmVOYW1lIHx8ICFwcmV2aW91c0lwIHx8ICFBcnJheS5pc0FycmF5KGRvbWFpbk5hbWVzKSB8fCBkb21haW5OYW1lcy5sZW5ndGggPT09IDApIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignTWlzc2luZyByZXF1aXJlZCBjb250ZXh0OiBhbWlJZCwgaG9zdGVkWm9uZUlkLCBob3N0ZWRab25lTmFtZSwgcHJldmlvdXNJcCwgYW5kIGRvbWFpbk5hbWVzLicpO1xuICAgIH1cblxuICAgIGNvbnN0IHZwYyA9IGVjMi5WcGMuZnJvbUxvb2t1cCh0aGlzLCAnRGVmYXVsdFZwYycsIHtcbiAgICAgIGlzRGVmYXVsdDogdHJ1ZSxcbiAgICB9KTtcblxuICAgIGNvbnN0IHNlY3VyaXR5R3JvdXAgPSBuZXcgZWMyLlNlY3VyaXR5R3JvdXAodGhpcywgJ1N1aXRlQ3JtU2VjdXJpdHlHcm91cCcsIHtcbiAgICAgIHZwYyxcbiAgICAgIGRlc2NyaXB0aW9uOiAnU3VpdGVDUk0gd2ViIGFuZCBTU0ggYWNjZXNzJyxcbiAgICAgIGFsbG93QWxsT3V0Ym91bmQ6IHRydWUsXG4gICAgfSk7XG5cbiAgICBzZWN1cml0eUdyb3VwLmFkZEluZ3Jlc3NSdWxlKGVjMi5QZWVyLmFueUlwdjQoKSwgZWMyLlBvcnQudGNwKDgwKSwgJ0hUVFAnKTtcbiAgICBzZWN1cml0eUdyb3VwLmFkZEluZ3Jlc3NSdWxlKGVjMi5QZWVyLmFueUlwdjQoKSwgZWMyLlBvcnQudGNwKDQ0MyksICdIVFRQUycpO1xuXG4gICAgY29uc3QgaW5zdGFuY2VSb2xlID0gbmV3IGlhbS5Sb2xlKHRoaXMsICdTdWl0ZUNybUluc3RhbmNlUm9sZScsIHtcbiAgICAgIGFzc3VtZWRCeTogbmV3IGlhbS5TZXJ2aWNlUHJpbmNpcGFsKCdlYzIuYW1hem9uYXdzLmNvbScpLFxuICAgICAgbWFuYWdlZFBvbGljaWVzOiBbXG4gICAgICAgIGlhbS5NYW5hZ2VkUG9saWN5LmZyb21Bd3NNYW5hZ2VkUG9saWN5TmFtZSgnQW1hem9uU1NNTWFuYWdlZEluc3RhbmNlQ29yZScpLFxuICAgICAgXSxcbiAgICB9KTtcblxuICAgIGNvbnN0IGluc3RhbmNlUHJvZmlsZSA9IG5ldyBpYW0uQ2ZuSW5zdGFuY2VQcm9maWxlKHRoaXMsICdTdWl0ZUNybUluc3RhbmNlUHJvZmlsZScsIHtcbiAgICAgIHJvbGVzOiBbaW5zdGFuY2VSb2xlLnJvbGVOYW1lXSxcbiAgICB9KTtcblxuICAgIGNvbnN0IGxhdW5jaFRlbXBsYXRlID0gbmV3IGVjMi5DZm5MYXVuY2hUZW1wbGF0ZSh0aGlzLCAnU3VpdGVDcm1MYXVuY2hUZW1wbGF0ZScsIHtcbiAgICAgIGxhdW5jaFRlbXBsYXRlTmFtZTogJ3N1aXRlLWNybS1mb3JwcmludGluZHVzdHJ5LXQzLW1pY3JvJyxcbiAgICAgIGxhdW5jaFRlbXBsYXRlRGF0YToge1xuICAgICAgICBpbWFnZUlkOiBhbWlJZCxcbiAgICAgICAgaW5zdGFuY2VUeXBlOiAndDMubWljcm8nLFxuICAgICAgICBzZWN1cml0eUdyb3VwSWRzOiBbc2VjdXJpdHlHcm91cC5zZWN1cml0eUdyb3VwSWRdLFxuICAgICAgICBtZXRhZGF0YU9wdGlvbnM6IHtcbiAgICAgICAgICBodHRwRW5kcG9pbnQ6ICdlbmFibGVkJyxcbiAgICAgICAgICBodHRwVG9rZW5zOiAncmVxdWlyZWQnLFxuICAgICAgICB9LFxuICAgICAgICB0YWdTcGVjaWZpY2F0aW9uczogW1xuICAgICAgICAgIHtcbiAgICAgICAgICAgIHJlc291cmNlVHlwZTogJ2luc3RhbmNlJyxcbiAgICAgICAgICAgIHRhZ3M6IFtcbiAgICAgICAgICAgICAgeyBrZXk6ICdOYW1lJywgdmFsdWU6ICdzdWl0ZS1jcm0tZm9ycHJpbnRpbmR1c3RyeS1lYzInIH0sXG4gICAgICAgICAgICAgIHsga2V5OiAnTWlncmF0ZWRGcm9tJywgdmFsdWU6ICdMaWdodHNhaWw6c3VpdGVfY3JtX0ZPclByaW50SW5kdXN0cnknIH0sXG4gICAgICAgICAgICBdLFxuICAgICAgICAgIH0sXG4gICAgICAgICAge1xuICAgICAgICAgICAgcmVzb3VyY2VUeXBlOiAndm9sdW1lJyxcbiAgICAgICAgICAgIHRhZ3M6IFtcbiAgICAgICAgICAgICAgeyBrZXk6ICdOYW1lJywgdmFsdWU6ICdzdWl0ZS1jcm0tZm9ycHJpbnRpbmR1c3RyeS1yb290JyB9LFxuICAgICAgICAgICAgXSxcbiAgICAgICAgICB9LFxuICAgICAgICBdLFxuICAgICAgfSxcbiAgICB9KTtcblxuICAgIGNvbnN0IGluc3RhbmNlID0gbmV3IGVjMi5DZm5JbnN0YW5jZSh0aGlzLCAnU3VpdGVDcm1JbnN0YW5jZScsIHtcbiAgICAgIGlhbUluc3RhbmNlUHJvZmlsZTogaW5zdGFuY2VQcm9maWxlLnJlZixcbiAgICAgIGxhdW5jaFRlbXBsYXRlOiB7XG4gICAgICAgIGxhdW5jaFRlbXBsYXRlSWQ6IGxhdW5jaFRlbXBsYXRlLnJlZixcbiAgICAgICAgdmVyc2lvbjogbGF1bmNoVGVtcGxhdGUuYXR0ckxhdGVzdFZlcnNpb25OdW1iZXIsXG4gICAgICB9LFxuICAgICAgc3VibmV0SWQ6IHZwYy5wdWJsaWNTdWJuZXRzWzBdLnN1Ym5ldElkLFxuICAgICAgdGFnczogW1xuICAgICAgICB7IGtleTogJ05hbWUnLCB2YWx1ZTogJ3N1aXRlLWNybS1mb3JwcmludGluZHVzdHJ5LWVjMicgfSxcbiAgICAgICAgeyBrZXk6ICdNaWdyYXRlZEZyb20nLCB2YWx1ZTogJ0xpZ2h0c2FpbDpzdWl0ZV9jcm1fRk9yUHJpbnRJbmR1c3RyeScgfSxcbiAgICAgIF0sXG4gICAgfSk7XG5cbiAgICBjb25zdCBlbGFzdGljSXAgPSBuZXcgZWMyLkNmbkVJUCh0aGlzLCAnU3VpdGVDcm1FbGFzdGljSXAnLCB7XG4gICAgICBkb21haW46ICd2cGMnLFxuICAgICAgdGFnczogW1xuICAgICAgICB7IGtleTogJ05hbWUnLCB2YWx1ZTogJ3N1aXRlLWNybS1mb3JwcmludGluZHVzdHJ5LWVpcCcgfSxcbiAgICAgIF0sXG4gICAgfSk7XG5cbiAgICBuZXcgZWMyLkNmbkVJUEFzc29jaWF0aW9uKHRoaXMsICdTdWl0ZUNybUVsYXN0aWNJcEFzc29jaWF0aW9uJywge1xuICAgICAgYWxsb2NhdGlvbklkOiBlbGFzdGljSXAuYXR0ckFsbG9jYXRpb25JZCxcbiAgICAgIGluc3RhbmNlSWQ6IGluc3RhbmNlLnJlZixcbiAgICB9KTtcblxuICAgIGZvciAoY29uc3QgZG9tYWluTmFtZSBvZiBkb21haW5OYW1lcykge1xuICAgICAgY29uc3Qgbm9ybWFsaXplZERvbWFpbk5hbWUgPSBkb21haW5OYW1lLmVuZHNXaXRoKCcuJykgPyBkb21haW5OYW1lIDogYCR7ZG9tYWluTmFtZX0uYDtcbiAgICAgIGNvbnN0IHJlY29yZElkID0gYFJlY29yZCR7ZG9tYWluTmFtZS5yZXBsYWNlKC9bXkEtWmEtejAtOV0vZywgJycpfWA7XG5cbiAgICAgIG5ldyBjci5Bd3NDdXN0b21SZXNvdXJjZSh0aGlzLCByZWNvcmRJZCwge1xuICAgICAgICBvbkNyZWF0ZTogdGhpcy5yb3V0ZTUzQ2hhbmdlUmVjb3JkQ2FsbChob3N0ZWRab25lSWQsIG5vcm1hbGl6ZWREb21haW5OYW1lLCBlbGFzdGljSXAucmVmKSxcbiAgICAgICAgb25VcGRhdGU6IHRoaXMucm91dGU1M0NoYW5nZVJlY29yZENhbGwoaG9zdGVkWm9uZUlkLCBub3JtYWxpemVkRG9tYWluTmFtZSwgZWxhc3RpY0lwLnJlZiksXG4gICAgICAgIG9uRGVsZXRlOiB0aGlzLnJvdXRlNTNDaGFuZ2VSZWNvcmRDYWxsKGhvc3RlZFpvbmVJZCwgbm9ybWFsaXplZERvbWFpbk5hbWUsIHByZXZpb3VzSXApLFxuICAgICAgICBwb2xpY3k6IGNyLkF3c0N1c3RvbVJlc291cmNlUG9saWN5LmZyb21TdGF0ZW1lbnRzKFtcbiAgICAgICAgICBuZXcgaWFtLlBvbGljeVN0YXRlbWVudCh7XG4gICAgICAgICAgICBhY3Rpb25zOiBbJ3JvdXRlNTM6Q2hhbmdlUmVzb3VyY2VSZWNvcmRTZXRzJ10sXG4gICAgICAgICAgICByZXNvdXJjZXM6IFtgYXJuOiR7Y2RrLkF3cy5QQVJUSVRJT059OnJvdXRlNTM6Ojpob3N0ZWR6b25lLyR7aG9zdGVkWm9uZUlkfWBdLFxuICAgICAgICAgIH0pLFxuICAgICAgICBdKSxcbiAgICAgICAgaW5zdGFsbExhdGVzdEF3c1NkazogZmFsc2UsXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICBuZXcgQ2ZuT3V0cHV0KHRoaXMsICdJbnN0YW5jZUlkJywge1xuICAgICAgdmFsdWU6IGluc3RhbmNlLnJlZixcbiAgICB9KTtcblxuICAgIG5ldyBDZm5PdXRwdXQodGhpcywgJ0VsYXN0aWNJcCcsIHtcbiAgICAgIHZhbHVlOiBlbGFzdGljSXAucmVmLFxuICAgIH0pO1xuXG4gICAgbmV3IENmbk91dHB1dCh0aGlzLCAnTGF1bmNoVGVtcGxhdGVJZCcsIHtcbiAgICAgIHZhbHVlOiBsYXVuY2hUZW1wbGF0ZS5yZWYsXG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIHJvdXRlNTNDaGFuZ2VSZWNvcmRDYWxsKGhvc3RlZFpvbmVJZDogc3RyaW5nLCBkb21haW5OYW1lOiBzdHJpbmcsIGlwQWRkcmVzczogc3RyaW5nKTogY3IuQXdzU2RrQ2FsbCB7XG4gICAgcmV0dXJuIHtcbiAgICAgIHNlcnZpY2U6ICdSb3V0ZTUzJyxcbiAgICAgIGFjdGlvbjogJ2NoYW5nZVJlc291cmNlUmVjb3JkU2V0cycsXG4gICAgICBwYXJhbWV0ZXJzOiB7XG4gICAgICAgIEhvc3RlZFpvbmVJZDogaG9zdGVkWm9uZUlkLFxuICAgICAgICBDaGFuZ2VCYXRjaDoge1xuICAgICAgICAgIENoYW5nZXM6IFtcbiAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgQWN0aW9uOiAnVVBTRVJUJyxcbiAgICAgICAgICAgICAgUmVzb3VyY2VSZWNvcmRTZXQ6IHtcbiAgICAgICAgICAgICAgICBOYW1lOiBkb21haW5OYW1lLFxuICAgICAgICAgICAgICAgIFR5cGU6ICdBJyxcbiAgICAgICAgICAgICAgICBUVEw6IDYwLFxuICAgICAgICAgICAgICAgIFJlc291cmNlUmVjb3JkczogW3sgVmFsdWU6IGlwQWRkcmVzcyB9XSxcbiAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgXSxcbiAgICAgICAgfSxcbiAgICAgIH0sXG4gICAgICBwaHlzaWNhbFJlc291cmNlSWQ6IGNyLlBoeXNpY2FsUmVzb3VyY2VJZC5vZihgJHtkb21haW5OYW1lfS1BYCksXG4gICAgfTtcbiAgfVxufVxuIl19