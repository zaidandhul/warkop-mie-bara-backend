USE kopi_miebara;

ALTER TABLE orders
  MODIFY payment_method ENUM('online', 'cashier', 'qris') NOT NULL,
  ADD COLUMN qris_claimed_at TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN qris_reference VARCHAR(100) NULL UNIQUE;
