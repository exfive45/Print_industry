#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { SuiteCrmEc2Stack } from '../lib/suite-crm-ec2-stack';

const app = new cdk.App();
const account = app.node.tryGetContext('account') as string;
const region = app.node.tryGetContext('region') as string;

new SuiteCrmEc2Stack(app, 'PrintIndustrySuiteCrmEc2Stack', {
  env: {
    account,
    region,
  },
});
