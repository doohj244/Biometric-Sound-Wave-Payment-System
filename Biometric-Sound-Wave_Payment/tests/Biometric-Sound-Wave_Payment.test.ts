import { describe, it, expect, beforeEach } from 'vitest';
import { Clarinet, Tx, Chain, Account, types } from '@hirosystems/clarinet-sdk';

const CONTRACT_NAME = 'biometric-sound-wave-payment';

describe('Biometric Sound-Wave Payment System', () => {
  let chain;
  let accounts;
  let deployer;
  let user1;
  let user2;

  beforeEach(() => {
    const clarinet = new Clarinet();
    chain = clarinet.createEmptyChain();
    accounts = clarinet.getAccounts();
    deployer = accounts.get('deployer');
    user1 = accounts.get('wallet_1');
    user2 = accounts.get('wallet_2');
  });

  describe('User Registration', () => {
    it('should register a new user with acoustic biometric data', () => {
      const acousticHash = '0x' + '1234567890abcdef'.repeat(8); // 64-byte hash
      const frequencyPattern = [440, 523, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];
      const amplitudeData = [100, 95, 90, 85, 80, 75, 70, 65, 60, 55];

      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME,
          'register-user',
          [
            types.buff(acousticHash),
            types.list(frequencyPattern.map(f => types.uint(f))),
            types.list(amplitudeData.map(a => types.uint(a)))
          ],
          user1.address
        )
      ]);

      expect(block.receipts).toHaveLength(1);
      expect(block.receipts[0].result).toContain('(ok u1)'); // First signature ID
    });

    it('should prevent duplicate user registration', () => {
      const acousticHash = '0x' + '1234567890abcdef'.repeat(8);
      const frequencyPattern = [440, 523, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];
      const amplitudeData = [100, 95, 90, 85, 80, 75, 70, 65, 60, 55];

      // First registration
      chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME,
          'register-user',
          [
            types.buff(acousticHash),
            types.list(frequencyPattern.map(f => types.uint(f))),
            types.list(amplitudeData.map(a => types.uint(a)))
          ],
          user1.address
        )
      ]);

      // Second registration attempt
      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME,
          'register-user',
          [
            types.buff(acousticHash),
            types.list(frequencyPattern.map(f => types.uint(f))),
            types.list(amplitudeData.map(a => types.uint(a)))
          ],
          user1.address
        )
      ]);

      expect(block.receipts[0].result).toContain('(err u406)'); // ERR_USER_ALREADY_EXISTS
    });
  });

  describe('User Profile Management', () => {
    beforeEach(() => {
      // Register user1 for tests
      const acousticHash = '0x' + '1234567890abcdef'.repeat(8);
      const frequencyPattern = [440, 523, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];
      const amplitudeData = [100, 95, 90, 85, 80, 75, 70, 65, 60, 55];

      chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME,
          'register-user',
          [
            types.buff(acousticHash),
            types.list(frequencyPattern.map(f => types.uint(f))),
            types.list(amplitudeData.map(a => types.uint(a)))
          ],
          user1.address
        )
      ]);
    });

    it('should retrieve user profile', () => {
      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME,
          'get-user-profile',
          [types.principal(user1.address)],
          user1.address
        )
      ]);

      const result = block.receipts[0].result;
      expect(result).toContain('is-active: true');
      expect(result).toContain('total-payments: u0');
    });

    it('should check if user is active', () => {
      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME,
          'is-user-active',
          [types.principal(user1.address)],
          user1.address
        )
      ]);

      expect(block.receipts[0].result).toBe('true');
    });

    it('should allow owner to deactivate user', () => {
      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME,
          'deactivate-user',
          [types.principal(user1.address)],
          deployer.address
        )
      ]);

      expect(block.receipts[0].result).toContain('(ok true)');

      // Verify user is deactivated
      const checkBlock = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME,
          'is-user-active',
          [types.principal(user1.address)],
          user1.address
        )
      ]);

      expect(checkBlock.receipts[0].result).toBe('false');
    });
  });

  describe('Payment Processing', () => {
    beforeEach(() => {
      // Register both users
      const acousticHash1 = '0x' + '1234567890abcdef'.repeat(8);
      const acousticHash2 = '0x' + 'fedcba0987654321'.repeat(8);
      const frequencyPattern = [440, 523, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];
      const amplitudeData = [100, 95, 90, 85, 80, 75, 70, 65, 60, 55];

      chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME,
          'register-user',
          [
            types.buff(acousticHash1),
            types.list(frequencyPattern.map(f => types.uint(f))),
            types.list(amplitudeData.map(a => types.uint(a)))
          ],
          user1.address
        ),
        Tx.contractCall(
          CONTRACT_NAME,
          'register-user',
          [
            types.buff(acousticHash2),
            types.list(frequencyPattern.map(f => types.uint(f))),
            types.list(amplitudeData.map(a => types.uint(a)))
          ],
          user2.address
        )
      ]);
    });

    it('should process payment with valid acoustic signature', () => {
      const amount = 1000000; // 1 STX in microSTX
      const signatureId = 1; // user1's signature ID
      const frequencyPattern = [440, 523, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];
      const amplitudeData = [100, 95, 90, 85, 80, 75, 70, 65, 60, 55];

      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME,
          'process-payment',
          [
            types.principal(user2.address),
            types.uint(amount),
            types.uint(signatureId),
            types.list(frequencyPattern.map(f => types.uint(f))),
            types.list(amplitudeData.map(a => types.uint(a)))
          ],
          user1.address
        )
      ]);

      expect(block.receipts[0].result).toContain('(ok u1)'); // First transaction ID
    });

    it('should reject payment with invalid signature', () => {
      const amount = 1000000;
      const signatureId = 999; // Non-existent signature ID
      const frequencyPattern = [440, 523, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];
      const amplitudeData = [100, 95, 90, 85, 80, 75, 70, 65, 60, 55];

      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME,
          'process-payment',
          [
            types.principal(user2.address),
            types.uint(amount),
            types.uint(signatureId),
            types.list(frequencyPattern.map(f => types.uint(f))),
            types.list(amplitudeData.map(a => types.uint(a)))
          ],
          user1.address
        )
      ]);

      expect(block.receipts[0].result).toContain('(err u402)'); // ERR_INVALID_SIGNATURE
    });

    it('should reject payment from unregistered user', () => {
      const amount = 1000000;
      const signatureId = 1;
      const frequencyPattern = [440, 523, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];
      const amplitudeData = [100, 95, 90, 85, 80, 75, 70, 65, 60, 55];

      const unregisteredUser = accounts.get('wallet_3');

      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME,
          'process-payment',
          [
            types.principal(user2.address),
            types.uint(amount),
            types.uint(signatureId),
            types.list(frequencyPattern.map(f => types.uint(f))),
            types.list(amplitudeData.map(a => types.uint(a)))
          ],
          unregisteredUser.address
        )
      ]);

      expect(block.receipts[0].result).toContain('(err u404)'); // ERR_USER_NOT_REGISTERED
    });
  });

  describe('System Administration', () => {
    it('should get system statistics', () => {
      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME,
          'get-system-stats',
          [],
          deployer.address
        )
      ]);

      const result = block.receipts[0].result;
      expect(result).toContain('total-users:');
      expect(result).toContain('total-transactions:');
      expect(result).toContain('system-fee-rate: u2');
    });

    it('should allow owner to update fee rate', () => {
      const newFeeRate = 5; // 5%

      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME,
          'update-fee-rate',
          [types.uint(newFeeRate)],
          deployer.address
        )
      ]);

      expect(block.receipts[0].result).toContain('(ok true)');

      // Verify fee rate was updated
      const statsBlock = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME,
          'get-system-stats',
          [],
          deployer.address
        )
      ]);

      expect(statsBlock.receipts[0].result).toContain('system-fee-rate: u5');
    });

    it('should prevent non-owner from updating fee rate', () => {
      const newFeeRate = 5;

      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME,
          'update-fee-rate',
          [types.uint(newFeeRate)],
          user1.address
        )
      ]);

      expect(block.receipts[0].result).toContain('(err u401)'); // ERR_UNAUTHORIZED
    });

    it('should prevent setting fee rate above maximum', () => {
      const invalidFeeRate = 15; // 15% (above 10% max)

      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME,
          'update-fee-rate',
          [types.uint(invalidFeeRate)],
          deployer.address
        )
      ]);

      expect(block.receipts[0].result).toContain('(err u405)'); // ERR_INVALID_PAYMENT
    });
  });

  describe('Acoustic Signature Management', () => {
    it('should update acoustic signature for authorized user', () => {
      // First register a user
      const acousticHash = '0x' + '1234567890abcdef'.repeat(8);
      const frequencyPattern = [440, 523, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];
      const amplitudeData = [100, 95, 90, 85, 80, 75, 70, 65, 60, 55];

      chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME,
          'register-user',
          [
            types.buff(acousticHash),
            types.list(frequencyPattern.map(f => types.uint(f))),
            types.list(amplitudeData.map(a => types.uint(a)))
          ],
          user1.address
        )
      ]);

      // Update signature
      const newFrequencyPattern = [450, 533, 669, 794, 890, 1057, 1185, 1329, 1578, 1770];
      const newAmplitudeData = [105, 100, 95, 90, 85, 80, 75, 70, 65, 60];

      const block = chain.mineBlock([
        Tx.contractCall(
          CONTRACT_NAME,
          'update-acoustic-signature',
          [
            types.uint(1), // signature ID
            types.list(newFrequencyPattern.map(f => types.uint(f))),
            types.list(newAmplitudeData.map(a => types.uint(a)))
          ],
          user1.address
        )
      ]);

      expect(block.receipts[0].result).toContain('(ok true)');
    });
  });
});