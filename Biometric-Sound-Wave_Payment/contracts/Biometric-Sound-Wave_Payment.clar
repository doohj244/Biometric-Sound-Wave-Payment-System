;; Biometric Sound-Wave Payment System
;; Smart Contract for Clarinet/Stacks Blockchain

;; Define constants
(define-constant CONTRACT_OWNER tx-sender)
(define-constant ERR_UNAUTHORIZED (err u401))
(define-constant ERR_INVALID_SIGNATURE (err u402))
(define-constant ERR_INSUFFICIENT_FUNDS (err u403))
(define-constant ERR_USER_NOT_REGISTERED (err u404))
(define-constant ERR_INVALID_PAYMENT (err u405))
(define-constant ERR_USER_ALREADY_EXISTS (err u406))
(define-constant MIN_CONFIDENCE_SCORE u85)

;; Define data structures
(define-map user-profiles
  { user-id: principal }
  {
    acoustic-hash: (buff 64),
    registration-id: uint,
    total-payments: uint,
    is-active: bool
  }
)

(define-map acoustic-signatures
  { signature-id: uint }
  {
    user-id: principal,
    frequency-pattern: (list 10 uint),
    amplitude-data: (list 10 uint),
    duration: uint,
    confidence-score: uint,
    creation-order: uint
  }
)

(define-map payment-transactions
  { tx-id: uint }
  {
    from-user: principal,
    to-user: principal,
    amount: uint,
    acoustic-signature: uint,
    verification-score: uint,
    transaction-order: uint,
    status: (string-ascii 20)
  }
)

;; Define data variables for counters and tracking
(define-data-var total-users uint u0)
(define-data-var total-transactions uint u0)
(define-data-var signature-counter uint u0)
(define-data-var transaction-counter uint u0)
(define-data-var registration-counter uint u0)
(define-data-var system-fee-rate uint u2) ;; 2% fee

;; Register user with acoustic biometric
(define-public (register-user (acoustic-hash (buff 64)) (frequency-pattern (list 10 uint)) (amplitude-data (list 10 uint)))
  (let (
    (user-id tx-sender)
    (signature-id (+ (var-get signature-counter) u1))
    (registration-id (+ (var-get registration-counter) u1))
  )
    (asserts! (is-none (map-get? user-profiles { user-id: user-id })) ERR_USER_ALREADY_EXISTS)
    
    ;; Store user profile
    (map-set user-profiles
      { user-id: user-id }
      {
        acoustic-hash: acoustic-hash,
        registration-id: registration-id,
        total-payments: u0,
        is-active: true
      }
    )
    
    ;; Store acoustic signature
    (map-set acoustic-signatures
      { signature-id: signature-id }
      {
        user-id: user-id,
        frequency-pattern: frequency-pattern,
        amplitude-data: amplitude-data,
        duration: u0,
        confidence-score: u100,
        creation-order: registration-id
      }
    )
    
    ;; Update counters
    (var-set signature-counter signature-id)
    (var-set registration-counter registration-id)
    (var-set total-users (+ (var-get total-users) u1))
    
    (ok signature-id)
  )
)

;; Verify acoustic signature
(define-private (verify-acoustic-signature (signature-id uint) (user-id principal) (new-frequency (list 10 uint)) (new-amplitude (list 10 uint)))
  (match (map-get? acoustic-signatures { signature-id: signature-id })
    stored-signature
    (let (
      (stored-frequency (get frequency-pattern stored-signature))
      (stored-amplitude (get amplitude-data stored-signature))
      (signature-owner (get user-id stored-signature))
    )
      (and
        (is-eq signature-owner user-id)
        (>= (calculate-similarity stored-frequency new-frequency stored-amplitude new-amplitude) MIN_CONFIDENCE_SCORE)
      )
    )
    false
  )
)

;; Calculate similarity score between acoustic patterns
(define-private (calculate-similarity (freq1 (list 10 uint)) (freq2 (list 10 uint)) (amp1 (list 10 uint)) (amp2 (list 10 uint)))
  (let (
    (freq-score (calculate-pattern-match freq1 freq2))
    (amp-score (calculate-pattern-match amp1 amp2))
  )
    (/ (+ freq-score amp-score) u2)
  )
)

;; Calculate pattern matching score using simple comparison
(define-private (calculate-pattern-match (pattern1 (list 10 uint)) (pattern2 (list 10 uint)))
  (let (
    (differences (map abs-diff pattern1 pattern2))
    (total-diff (fold + differences u0))
    (max-possible-diff u1000)
  )
    (if (<= total-diff max-possible-diff)
      (- u100 (/ (* total-diff u100) max-possible-diff))
      u0
    )
  )
)

;; Helper function for absolute difference
(define-private (abs-diff (a uint) (b uint))
  (if (>= a b) (- a b) (- b a))
)

;; Process payment with acoustic authentication
(define-public (process-payment 
  (to-user principal) 
  (amount uint) 
  (signature-id uint)
  (frequency-pattern (list 10 uint))
  (amplitude-data (list 10 uint))
)
  (let (
    (from-user tx-sender)
    (tx-id (+ (var-get transaction-counter) u1))
    (transaction-order (+ (var-get total-transactions) u1))
  )
    ;; Get and verify user profile
    (match (map-get? user-profiles { user-id: from-user })
      user-profile
      (begin
        ;; Verify user is active
        (asserts! (get is-active user-profile) ERR_UNAUTHORIZED)
        
        ;; Verify acoustic signature
        (asserts! (verify-acoustic-signature signature-id from-user frequency-pattern amplitude-data) ERR_INVALID_SIGNATURE)
        
        ;; Check minimum amount
        (asserts! (>= amount u1) ERR_INSUFFICIENT_FUNDS)
        
        ;; Calculate fees
        (let (
          (system-fee (/ (* amount (var-get system-fee-rate)) u100))
          (net-amount (- amount system-fee))
        )
          ;; Process the payment (simplified for demo)
          (try! (stx-transfer? net-amount from-user to-user))
          (try! (stx-transfer? system-fee from-user CONTRACT_OWNER))
          
          ;; Record transaction
          (map-set payment-transactions
            { tx-id: tx-id }
            {
              from-user: from-user,
              to-user: to-user,
              amount: amount,
              acoustic-signature: signature-id,
              verification-score: u95,
              transaction-order: transaction-order,
              status: "completed"
            }
          )
          
          ;; Update user statistics
          (map-set user-profiles
            { user-id: from-user }
            (merge user-profile { total-payments: (+ (get total-payments user-profile) u1) })
          )
          
          ;; Update counters
          (var-set transaction-counter tx-id)
          (var-set total-transactions transaction-order)
          
          (ok tx-id)
        )
      )
      ERR_USER_NOT_REGISTERED
    )
  )
)

;; Get user profile
(define-read-only (get-user-profile (user-id principal))
  (map-get? user-profiles { user-id: user-id })
)

;; Get acoustic signature
(define-read-only (get-acoustic-signature (signature-id uint))
  (map-get? acoustic-signatures { signature-id: signature-id })
)

;; Get transaction details
(define-read-only (get-transaction (tx-id uint))
  (map-get? payment-transactions { tx-id: tx-id })
)

;; Get system statistics
(define-read-only (get-system-stats)
  {
    total-users: (var-get total-users),
    total-transactions: (var-get total-transactions),
    system-fee-rate: (var-get system-fee-rate),
    signature-counter: (var-get signature-counter),
    transaction-counter: (var-get transaction-counter),
    registration-counter: (var-get registration-counter)
  }
)

;; Update acoustic signature (for improved accuracy over time)
(define-public (update-acoustic-signature 
  (signature-id uint)
  (new-frequency-pattern (list 10 uint))
  (new-amplitude-data (list 10 uint))
)
  (let (
    (user-id tx-sender)
  )
    (match (map-get? acoustic-signatures { signature-id: signature-id })
      current-signature
      (begin
        (asserts! (is-eq (get user-id current-signature) user-id) ERR_UNAUTHORIZED)
        
        (map-set acoustic-signatures
          { signature-id: signature-id }
          (merge current-signature {
            frequency-pattern: new-frequency-pattern,
            amplitude-data: new-amplitude-data,
            confidence-score: u100,
            creation-order: (+ (var-get registration-counter) u1)
          })
        )
        (ok true)
      )
      ERR_INVALID_SIGNATURE
    )
  )
)

;; Emergency deactivate user (only contract owner)
(define-public (deactivate-user (user-id principal))
  (begin
    (asserts! (is-eq tx-sender CONTRACT_OWNER) ERR_UNAUTHORIZED)
    
    (match (map-get? user-profiles { user-id: user-id })
      user-profile
      (begin
        (map-set user-profiles
          { user-id: user-id }
          (merge user-profile { is-active: false })
        )
        (ok true)
      )
      ERR_USER_NOT_REGISTERED
    )
  )
)

;; Update system fee rate (only contract owner)
(define-public (update-fee-rate (new-rate uint))
  (begin
    (asserts! (is-eq tx-sender CONTRACT_OWNER) ERR_UNAUTHORIZED)
    (asserts! (<= new-rate u10) ERR_INVALID_PAYMENT) ;; Max 10% fee
    (var-set system-fee-rate new-rate)
    (ok true)
  )
)

;; Get user's signature ID by searching (helper function)
(define-read-only (find-user-signature (user-id principal))
  (let (
    (current-counter (var-get signature-counter))
  )
    ;; In a real implementation, you'd maintain a separate map for user->signature mapping
    ;; This is a simplified version for demonstration
    (if (> current-counter u0)
      (some current-counter)
      none
    )
  )
)

;; Check if user exists and is active
(define-read-only (is-user-active (user-id principal))
  (match (map-get? user-profiles { user-id: user-id })
    user-profile (get is-active user-profile)
    false
  )
)