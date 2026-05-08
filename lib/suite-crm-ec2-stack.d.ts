import { Stack, StackProps } from 'aws-cdk-lib';
import { Construct } from 'constructs';
export declare class SuiteCrmEc2Stack extends Stack {
    constructor(scope: Construct, id: string, props?: StackProps);
    private route53ChangeRecordCall;
}
