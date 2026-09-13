// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Script.sol";
import "../src/DealRegistry.sol";

contract DeployDealRegistry is Script {
    function run() external {
        // The CRE reporter address — this is the backend relay key
        // that will call reportResult() with CRE workflow results.
        // In production, this would be the CRE workflow's own onchain identity.
        address creReporter = vm.envAddress("CRE_REPORTER_ADDRESS");

        vm.startBroadcast();

        DealRegistry registry = new DealRegistry(creReporter);

        vm.stopBroadcast();

        console.log("DealRegistry deployed at:", address(registry));
        console.log("CRE Reporter set to:", creReporter);
    }
}
