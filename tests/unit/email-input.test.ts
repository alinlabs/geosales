import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMAIL_QUICK_DOMAINS,
  applyEmailDomainSuggestion,
  getEmailDomainSuggestions,
} from '../../src/lib/utilitas/email-input.ts';

describe('email-input helper', () => {
  it('menyarankan gmail.com secara default saat pengguna mengetik "@"', () => {
    assert.deepEqual([...EMAIL_QUICK_DOMAINS], ['gmail.com']);

    assert.deepEqual(getEmailDomainSuggestions('budi@'), [
      {
        domain: 'gmail.com',
        email: 'budi@gmail.com',
        localPart: 'budi',
        domainQuery: '',
      },
    ]);

    assert.deepEqual(getEmailDomainSuggestions('budi@gm'), [
      {
        domain: 'gmail.com',
        email: 'budi@gmail.com',
        localPart: 'budi',
        domainQuery: 'gm',
      },
    ]);

    assert.deepEqual(getEmailDomainSuggestions('Budi@GM'), [
      {
        domain: 'gmail.com',
        email: 'Budi@gmail.com',
        localPart: 'Budi',
        domainQuery: 'GM',
      },
    ]);
  });

  it('tidak menampilkan saran bila input belum valid, sudah lengkap, atau tidak cocok', () => {
    assert.deepEqual(getEmailDomainSuggestions(''), []);
    assert.deepEqual(getEmailDomainSuggestions('budi'), []);
    assert.deepEqual(getEmailDomainSuggestions('@gmail'), []);
    assert.deepEqual(getEmailDomainSuggestions('budi@gmail.com'), []);
    assert.deepEqual(getEmailDomainSuggestions('budi@GMAIL.COM'), []);
    assert.deepEqual(getEmailDomainSuggestions('budi@yahoo'), []);
    assert.deepEqual(getEmailDomainSuggestions('budi@@'), []);
    assert.deepEqual(getEmailDomainSuggestions('budi santoso@'), []);
  });

  it('menerapkan saran domain secara akurat', () => {
    assert.equal(applyEmailDomainSuggestion('budi@', 'gmail.com'), 'budi@gmail.com');
    assert.equal(applyEmailDomainSuggestion('budi@gm', 'gmail.com'), 'budi@gmail.com');
    assert.equal(applyEmailDomainSuggestion('budi@', '@gmail.com'), 'budi@gmail.com');
    assert.equal(applyEmailDomainSuggestion('budi', 'gmail.com'), 'budi');
    assert.equal(applyEmailDomainSuggestion('@', 'gmail.com'), '@');
  });
});
