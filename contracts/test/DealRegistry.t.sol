// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../src/DealRegistry.sol";

contract DealRegistryTest is Test {
    DealRegistry public registry;

    address reporter = makeAddr("reporter");
    address payer = makeAddr("payer");
    address payee = makeAddr("payee");
    address nobody = makeAddr("nobody");

    bytes32 dealId = keccak256("deal-001");
    uint256 amount = 150_000_000; // $150 USDC (6 decimals)

    function setUp() public {
        registry = new DealRegistry(reporter);
    }

    /// @notice Test 1: create a deal then settle it — happy path
    function test_createAndSettle() public {
        registry.createDeal(dealId, payer, payee, amount);

        // Verify deal was created correctly
        (address storedPayer, address storedPayee, uint256 storedAmount, DealRegistry.Status status) =
            registry.deals(dealId);
        assertEq(storedPayer, payer);
        assertEq(storedPayee, payee);
        assertEq(storedAmount, amount);
        assertEq(uint256(status), uint256(DealRegistry.Status.Pending));

        // Reporter settles the deal
        vm.prank(reporter);
        registry.reportResult(dealId, true);

        // Verify it's settled
        (, , , DealRegistry.Status settledStatus) = registry.deals(dealId);
        assertEq(uint256(settledStatus), uint256(DealRegistry.Status.Settled));
    }

    /// @notice Test 2: create a deal then mark it insufficient — happy path
    function test_createAndInsufficient() public {
        registry.createDeal(dealId, payer, payee, amount);

        vm.prank(reporter);
        registry.reportResult(dealId, false);

        (, , , DealRegistry.Status status) = registry.deals(dealId);
        assertEq(uint256(status), uint256(DealRegistry.Status.Insufficient));
    }

    /// @notice Test 3: revert on double-report (trying to report after already resolved)
    function test_revertOnDoubleReport() public {
        registry.createDeal(dealId, payer, payee, amount);

        vm.prank(reporter);
        registry.reportResult(dealId, true);

        // Second report should revert
        vm.prank(reporter);
        vm.expectRevert(DealRegistry.DealNotPending.selector);
        registry.reportResult(dealId, true);
    }

    /// @notice Test 4: revert when unauthorized address tries to report
    function test_revertOnUnauthorizedReporter() public {
        registry.createDeal(dealId, payer, payee, amount);

        vm.prank(nobody);
        vm.expectRevert(DealRegistry.NotAuthorized.selector);
        registry.reportResult(dealId, true);
    }

    /// @notice Test 5: revert on duplicate dealId
    function test_revertOnDuplicateDealId() public {
        registry.createDeal(dealId, payer, payee, amount);

        vm.expectRevert(DealRegistry.DealAlreadyExists.selector);
        registry.createDeal(dealId, payer, payee, amount);
    }

    /// @notice Verify events are emitted correctly
    function test_emitsEvents() public {
        vm.expectEmit(true, true, true, true);
        emit DealRegistry.DealCreated(dealId, payer, payee, amount);
        registry.createDeal(dealId, payer, payee, amount);

        vm.prank(reporter);
        vm.expectEmit(true, false, false, false);
        emit DealRegistry.DealSettled(dealId);
        registry.reportResult(dealId, true);
    }

    /// @notice Verify insufficient event emission
    function test_emitsInsufficientEvent() public {
        bytes32 dealId2 = keccak256("deal-002");
        registry.createDeal(dealId2, payer, payee, amount);

        vm.prank(reporter);
        vm.expectEmit(true, false, false, false);
        emit DealRegistry.DealInsufficient(dealId2);
        registry.reportResult(dealId2, false);
    }
}
