// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title DealRegistry — TrustLine's onchain settlement layer
/// @notice Records agent-to-agent deals and gates fund release on a
///         Chainlink CRE Confidential Workflow result (SETTLE / INSUFFICIENT).
///         Only the authorized CRE reporter address can resolve a deal.
contract DealRegistry {
    enum Status { Pending, Settled, Insufficient }

    struct Deal {
        address payer;      // Agent A's Privy wallet address
        address payee;      // Agent B's address
        uint256 amount;     // deal amount in USDC base units (6 decimals)
        Status status;
    }

    mapping(bytes32 => Deal) public deals;

    /// @notice Address authorized to relay CRE workflow results onchain.
    address public creReporter;

    event DealCreated(bytes32 indexed dealId, address indexed payer, address indexed payee, uint256 amount);
    event DealSettled(bytes32 indexed dealId);
    event DealInsufficient(bytes32 indexed dealId);

    error NotAuthorized();
    error DealAlreadyExists();
    error DealNotPending();

    modifier onlyCreReporter() {
        if (msg.sender != creReporter) revert NotAuthorized();
        _;
    }

    constructor(address _creReporter) {
        creReporter = _creReporter;
    }

    /// @notice Register a new deal. Called by the backend when an agent
    ///         initiates a verify-and-pay request.
    /// @param dealId   Unique identifier for this deal
    /// @param payer    Agent A's wallet address (the one being solvency-checked)
    /// @param payee    Agent B's address (payment recipient)
    /// @param amount   Deal amount in USDC base units
    function createDeal(
        bytes32 dealId,
        address payer,
        address payee,
        uint256 amount
    ) external {
        if (deals[dealId].payer != address(0)) revert DealAlreadyExists();

        deals[dealId] = Deal({
            payer: payer,
            payee: payee,
            amount: amount,
            status: Status.Pending
        });

        emit DealCreated(dealId, payer, payee, amount);
    }

    /// @notice Report the CRE Confidential Workflow's solvency check result.
    ///         Only callable by the authorized CRE reporter.
    /// @param dealId     The deal being resolved
    /// @param sufficient true = SETTLE (payer is solvent), false = INSUFFICIENT
    function reportResult(bytes32 dealId, bool sufficient) external onlyCreReporter {
        Deal storage d = deals[dealId];
        if (d.status != Status.Pending) revert DealNotPending();

        if (sufficient) {
            d.status = Status.Settled;
            emit DealSettled(dealId);
        } else {
            d.status = Status.Insufficient;
            emit DealInsufficient(dealId);
        }
    }
}
