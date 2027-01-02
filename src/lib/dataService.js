import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  DEFAULT_AKAD_CATALOG,
  DEFAULT_APP_SETTINGS,
  DEFAULT_BANK_ACCOUNTS,
  DEFAULT_PRODA_LIST,
  SALIMAH_PD_LIST,
  generateAmilId,
  generateBszNo,
  generateRegNo,
  isBootstrapAdminProfile,
  isTargetExemptRelawan,
  normalizeDomisiliName,
} from './constants';
import { SEED_RELAWAN_IDS } from './relawanSeed';
import { RELAWAN_ID_REGEX, normalizeRelawanId } from './relawanImport';

function normalizeSalimahPd(cluster, rawPd) {
  if (cluster !== 'Salimah') return '';
  const s = String(rawPd || '').trim();
  return SALIMAH_PD_LIST.includes(s) ? s : '';
}

function isLegacyDefaultAkadCatalog(catalog) {
  if (!Array.isArray(catalog) || catalog.length === 0) return true;
  const names = new Set(catalog.map((a) => a?.name));
  const hasLegacyPlaceholders =
    names.has('Bencana Aceh Sumatera') &&
    names.has('Wakaf Melalui Uang') &&
    names.has('DSKL (Dana Sosial Keagamaan Lainnya)');
  const hasNewOfficial =
    names.has('Ifthor Ramadhan') || names.has('Wakaf Gedung Dakwah');
  return hasLegacyPlaceholders && !hasNewOfficial;
}

function getMissingOfficialAkads(catalog) {
  if (!Array.isArray(catalog)) return DEFAULT_AKAD_CATALOG;
  const existing = new Set(catalog.map((a) => String(a?.name || '').toLowerCase()));
  return DEFAULT_AKAD_CATALOG.filter((a) => !existing.has(a.name.toLowerCase()));
}

function isLegacyDefaultBankAccounts(accounts) {
  if (!Array.isArray(accounts) || accounts.length === 0) return true;
  const nums = new Set(accounts.map((a) => String(a?.accountNumber || '').trim()));
  const hasLegacyDemo =
    nums.has('7123456789') &&
    (nums.has('012301000456307') || nums.has('1400012345678'));
  const hasOfficial = nums.has('7087589506') || nums.has('7231422212');
  return hasLegacyDemo && !hasOfficial;
}

function hasPlaceholderRzAccount(accounts) {
  if (!Array.isArray(accounts)) return false;
  return accounts.some(
    (a) =>
      String(a?.bank || '').trim().toUpperCase() === 'RZ' &&
      (!a?.accountNumber || String(a.accountNumber).trim() === '-' || String(a.accountNumber).toLowerCase().includes('belum'))
  );
}

function mergeSettingsWithMigrations(rawData) {
  let merged = { ...DEFAULT_APP_SETTINGS, ...rawData };
  if (isLegacyDefaultAkadCatalog(merged.akadCatalog)) {
    merged = { ...merged, akadCatalog: DEFAULT_AKAD_CATALOG };
  } else {
    const missing = getMissingOfficialAkads(merged.akadCatalog);
    if (missing.length > 0) {
      merged = { ...merged, akadCatalog: [...merged.akadCatalog, ...missing] };
    }
  }
  if (isLegacyDefaultBankAccounts(merged.bankAccounts)) {
    merged = { ...merged, bankAccounts: DEFAULT_BANK_ACCOUNTS };
  } else if (hasPlaceholderRzAccount(merged.bankAccounts)) {
    merged = {
      ...merged,
      bankAccounts: merged.bankAccounts.filter(
        (a) =>
          !(
            String(a?.bank || '').trim().toUpperCase() === 'RZ' &&
            (!a?.accountNumber || String(a.accountNumber).trim() === '-' || String(a.accountNumber).toLowerCase().includes('belum'))
          )
      ),
    };
  }
  if (!merged.periodStartDate) {
    merged = { ...merged, periodStartDate: DEFAULT_APP_SETTINGS.periodStartDate };
  }
  if (!merged.periodEndDate) {
    merged = { ...merged, periodEndDate: DEFAULT_APP_SETTINGS.periodEndDate };
  }
  const hasLegacyProda =
    !Array.isArray(merged.prodaList) ||
    merged.prodaList.length === 0 ||
    merged.prodaList.some((p) => p?.name === 'Prowil' || p?.name === 'Pangkalpinang');
  if (hasLegacyProda) {
    merged = { ...merged, prodaList: DEFAULT_PRODA_LIST };
  }
  return merged;
}

export async function ensureUserProfile(firebaseUser, prodaList) {
  const ref = doc(db, 'users', firebaseUser.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return { id: snap.id, ...snap.data() };
    }
    const now = new Date().toISOString();
    const emailLower = (firebaseUser.email || '').toLowerCase().slice(0, 180);
    const isBootstrapAdmin = emailLower === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

    let inviteData = null;
    if (!isBootstrapAdmin && emailLower) {
      try {
        const inviteSnap = await getDoc(doc(db, 'staff_invites', emailLower));
        if (inviteSnap.exists() && inviteSnap.data()?.active === true) {
          inviteData = inviteSnap.data();
        }
      } catch {
        // No invite found or not permitted; proceed with default relawan profile
      }
    }

    const defaultProda = isBootstrapAdmin
      ? 'Kota Pangkal Pinang'
      : inviteData?.proda || 'Pangkalpinang';
    const isPreVerified = isBootstrapAdmin || Boolean(inviteData);
    const profile = {
      uid: firebaseUser.uid,
      name: (
        inviteData?.name ||
        firebaseUser.displayName ||
        emailLower.split('@')[0] ||
        'Pengguna'
      ).slice(0, 120),
      email: emailLower,
      role: isBootstrapAdmin ? 'admin' : inviteData?.role || 'relawan',
      amilId: inviteData?.amilId || generateAmilId(defaultProda, prodaList),
      proda: defaultProda,
      cluster: inviteData?.cluster === 'Salimah' ? 'Salimah' : 'Umum',
      salimahPd:
        inviteData?.cluster === 'Salimah'
          ? normalizeSalimahPd('Salimah', inviteData?.salimahPd)
          : '',
      phone: '',
      active: true,
      idStatus: isPreVerified ? 'verified' : 'unclaimed',
      requestedAmilId: '',
      requestedProda: '',
      requestedCluster: '',
      requestedSalimahPd: '',
      requestNote: '',
      requestedAt: '',
      createdAt: now,
      updatedAt: now,
    };
    if (inviteData && emailLower) {
      const batch = writeBatch(db);
      batch.set(ref, profile);
      batch.delete(doc(db, 'staff_invites', emailLower));
      await batch.commit();
    } else {
      await setDoc(ref, profile);
    }
    return { id: firebaseUser.uid, ...profile };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${firebaseUser.uid}`);
  }
}

export async function ensureAppSettings(userProfile) {
  const ref = doc(db, 'app_settings', 'main');
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      const needsAkadMig =
        isLegacyDefaultAkadCatalog(data.akadCatalog) ||
        getMissingOfficialAkads(data.akadCatalog).length > 0;
      const needsBankMig =
        isLegacyDefaultBankAccounts(data.bankAccounts) ||
        hasPlaceholderRzAccount(data.bankAccounts);
      const needsPeriodMig = !data.periodStartDate || !data.periodEndDate;
      const needsProdaMig =
        !Array.isArray(data.prodaList) ||
        data.prodaList.length === 0 ||
        data.prodaList.some((p) => p?.name === 'Prowil' || p?.name === 'Pangkalpinang');
      if (needsAkadMig || needsBankMig || needsPeriodMig || needsProdaMig) {
        const migrated = mergeSettingsWithMigrations(data);
        if (userProfile?.role === 'admin') {
          const payload = {
            ...migrated,
            updatedAt: new Date().toISOString(),
            updatedBy: userProfile.name,
          };
          await setDoc(ref, payload);
          return payload;
        }
        return migrated;
      }
      return mergeSettingsWithMigrations(data);
    }
    if (userProfile?.role === 'admin') {
      const now = new Date().toISOString();
      const initial = {
        ...DEFAULT_APP_SETTINGS,
        updatedAt: now,
        updatedBy: userProfile.name,
      };
      await setDoc(ref, initial);
      return initial;
    }
    return DEFAULT_APP_SETTINGS;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'app_settings/main');
  }
}

export function subscribeSettings(onData) {
  const ref = doc(db, 'app_settings', 'main');
  return onSnapshot(
    ref,
    (snap) => {
      onData(snap.exists() ? mergeSettingsWithMigrations(snap.data()) : DEFAULT_APP_SETTINGS);
    },
    (err) => handleFirestoreError(err, OperationType.GET, 'app_settings/main')
  );
}

export function subscribeUserProfile(uid, onData) {
  const ref = doc(db, 'users', uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) onData({ id: snap.id, ...snap.data() });
    },
    (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
  );
}

export function subscribeAllUsers(onData) {
  return onSnapshot(
    collection(db, 'users'),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'users')
  );
}

export function subscribeDonors(profile, onData) {
  const isStaff = profile.role === 'admin' || profile.role === 'keuangan';
  const q = isStaff
    ? collection(db, 'donors')
    : query(collection(db, 'donors'), where('ownerUid', '==', profile.uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'donors')
  );
}

export function subscribeDonations(profile, onData) {
  const isStaff = profile.role === 'admin' || profile.role === 'keuangan';
  const q = isStaff
    ? collection(db, 'donations')
    : query(collection(db, 'donations'), where('amilUid', '==', profile.uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'donations')
  );
}

export function subscribePersonalDonorDonations(email, onData) {
  if (!email) {
    onData([]);
    return () => {};
  }
  const q = query(collection(db, 'donations'), where('donorEmail', '==', email.toLowerCase()));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'donations')
  );
}

export function subscribeBankMutations(onData) {
  return onSnapshot(
    collection(db, 'bank_mutations'),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => String(b.uploadedAt || '').localeCompare(String(a.uploadedAt || '')));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'bank_mutations')
  );
}

export function subscribeAuditLogs(onData) {
  return onSnapshot(
    collection(db, 'audit_logs'),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      onData(list.slice(0, 100));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'audit_logs')
  );
}

export async function writeAuditLog({ action, entityType, entityId, regNo = '', actor, summary }) {
  try {
    await addDoc(collection(db, 'audit_logs'), {
      action,
      entityType,
      entityId,
      regNo,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      summary: summary.slice(0, 400),
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'audit_logs');
  }
}

export async function upsertDonorProfile(donorInput, actor) {
  const cleanWa = String(donorInput.wa || '').replace(/\D/g, '').slice(0, 30);
  const now = new Date().toISOString();
  const docId = `${actor.uid}_${cleanWa || Date.now()}`;
  const ref = doc(db, 'donors', docId);
  try {
    const existing = await getDoc(ref);
    const mutableFields = {
      name: donorInput.name.trim().slice(0, 120),
      category: donorInput.category || 'Perorangan',
      wa: cleanWa,
      email: (donorInput.email || '').trim().toLowerCase().slice(0, 180),
      npwp: (donorInput.npwp || '').trim().slice(0, 40),
      address: (donorInput.address || '').trim().slice(0, 300),
      updatedAt: now,
    };
    if (existing.exists()) {
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, {
        ...mutableFields,
        proda: actor.proda,
        ownerUid: actor.uid,
        createdAt: now,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `donors/${docId}`);
  }
}

export async function createDonationReport(payload, actor, settings) {
  const now = new Date().toISOString();
  const regNo = generateRegNo(actor.proda, settings.prodaList);
  const items = payload.items.map((it) => ({
    akad: it.akad,
    segment: it.segment,
    program: it.program,
    amount: Number(it.amount),
    note: (it.note || '').trim().slice(0, 200),
  }));
  const totalAmount = items.reduce((sum, i) => sum + i.amount, 0);

  const hasProof = Boolean(payload.proofImageData);
  const proofSizeBytes = hasProof ? payload.proofImageData.length : 0;

  const docData = {
    regNo,
    amilUid: actor.uid,
    amilId: actor.amilId,
    amilName: actor.name,
    proda: actor.proda,
    donorName: payload.donor.name.trim().slice(0, 120),
    donorCategory: payload.donor.category || 'Perorangan',
    donorWa: String(payload.donor.wa || '').replace(/\D/g, '').slice(0, 30),
    donorEmail: (payload.donor.email || '').trim().toLowerCase().slice(0, 180),
    donorNpwp: (payload.donor.npwp || '').trim().slice(0, 40),
    donorAddress: (payload.donor.address || '').trim().slice(0, 300),
    senderAccountName: (payload.donor.senderAccountName || '').trim().slice(0, 120),
    items,
    totalAmount,
    donationDate: payload.donationDate,
    transferTime: payload.transferTime || '',
    paymentMethod: payload.paymentMethod,
    destinationAccount: payload.destinationAccount,
    proofFileName: payload.proofFileName || '',
    proofImageData: '',
    hasProofDoc: hasProof,
    proofSizeBytes,
    status: 'pending',
    revisionCount: 0,
    history: [
      {
        at: now,
        actor: actor.name,
        note:
          payload.paymentMethod === 'Cash'
            ? 'Relawan terima tunai & lapor ke operator (PENDING)'
            : 'Dilaporkan relawan (PENDING)',
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  let created;
  try {
    created = await addDoc(collection(db, 'donations'), docData);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'donations');
  }

  if (hasProof) {
    try {
      await setDoc(doc(db, 'donation_proofs', created.id), {
        donationId: created.id,
        amilUid: actor.uid,
        donorEmail: docData.donorEmail,
        fileName: docData.proofFileName || 'bukti.jpg',
        imageData: payload.proofImageData,
        sizeBytes: proofSizeBytes,
        createdAt: now,
        updatedAt: now,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `donation_proofs/${created.id}`);
    }
  }

  await upsertDonorProfile(payload.donor, actor);
  await writeAuditLog({
    action: 'SUBMIT_DONATION',
    entityType: 'donation',
    entityId: created.id,
    regNo,
    actor,
    summary: `Input ${payload.paymentMethod} ${regNo} · ${docData.donorName} (Rp ${totalAmount.toLocaleString('id-ID')})`,
  });
  return { id: created.id, ...docData };
}

export async function reviseDonationReport(existing, payload, actor) {
  const now = new Date().toISOString();
  const items = payload.items.map((it) => ({
    akad: it.akad,
    segment: it.segment,
    program: it.program,
    amount: Number(it.amount),
    note: (it.note || '').trim().slice(0, 200),
  }));
  const totalAmount = items.reduce((sum, i) => sum + i.amount, 0);
  const nextRev = (Number(existing.revisionCount) || 0) + 1;
  const donorEmail = (payload.donor.email || '').trim().toLowerCase().slice(0, 180);
  const hasNewProof = Boolean(payload.proofImageData);
  const nextProofSize = hasNewProof
    ? payload.proofImageData.length
    : Number(existing.proofSizeBytes) || (existing.proofImageData ? existing.proofImageData.length : 0);

  const updates = {
    donorName: payload.donor.name.trim().slice(0, 120),
    donorCategory: payload.donor.category || 'Perorangan',
    donorWa: String(payload.donor.wa || '').replace(/\D/g, '').slice(0, 30),
    donorEmail,
    donorNpwp: (payload.donor.npwp || '').trim().slice(0, 40),
    donorAddress: (payload.donor.address || '').trim().slice(0, 300),
    senderAccountName: (payload.donor.senderAccountName || '').trim().slice(0, 120),
    items,
    totalAmount,
    donationDate: payload.donationDate,
    transferTime: payload.transferTime || '',
    paymentMethod: payload.paymentMethod,
    destinationAccount: payload.destinationAccount,
    proofFileName: payload.proofFileName || existing.proofFileName || '',
    proofImageData: hasNewProof ? '' : existing.proofImageData || '',
    hasProofDoc: hasNewProof ? true : Boolean(existing.hasProofDoc),
    proofSizeBytes: nextProofSize,
    status: 'pending',
    revisionCount: nextRev,
    rejectionReason: '',
    verifiedByUid: '',
    verifiedByName: '',
    verifiedAt: '',
    bszNumber: '',
    matchedMutationId: '',
    history: [
      ...(existing.history || []),
      { at: now, actor: actor.name, note: `Revisi ke-${nextRev} & unggah ulang (PENDING)` },
    ],
    updatedAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'donations', existing.id), updates);
    if (hasNewProof) {
      const proofRef = doc(db, 'donation_proofs', existing.id);
      const prevProof = await getDoc(proofRef);
      const proofPayload = {
        donationId: existing.id,
        amilUid: existing.amilUid,
        donorEmail,
        fileName: updates.proofFileName || 'bukti.jpg',
        imageData: payload.proofImageData,
        sizeBytes: payload.proofImageData.length,
        createdAt: prevProof.exists() ? prevProof.data().createdAt || now : now,
        updatedAt: now,
      };
      batch.set(proofRef, proofPayload);
    }
    await batch.commit();
    await writeAuditLog({
      action: 'REVISE_DONATION',
      entityType: 'donation',
      entityId: existing.id,
      regNo: existing.regNo,
      actor,
      summary: `Revisi ke-${nextRev} untuk ${existing.regNo} (Rp ${totalAmount.toLocaleString('id-ID')})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `donations/${existing.id}`);
  }
}

export async function verifyDonationDecision(donation, isApproved, reason, actor, matchedMutation = null) {
  const now = new Date().toISOString();
  const bszNumber = isApproved ? generateBszNo() : '';

  const updates = {
    status: isApproved ? 'verified' : 'rejected',
    verifiedByUid: actor.uid,
    verifiedByName: actor.name,
    verifiedAt: now,
    rejectionReason: isApproved ? '' : String(reason || '').trim().slice(0, 400),
    bszNumber,
    matchedMutationId: isApproved && matchedMutation?.id && !matchedMutation.isLocal ? matchedMutation.id : '',
    history: [
      ...(donation.history || []),
      {
        at: now,
        actor: actor.name,
        note: isApproved
          ? `SAH (${bszNumber}) — data dikunci & siap kirim BSZ ke donatur`
          : `DITOLAK — ${String(reason || '').trim()}`.slice(0, 400),
      },
    ],
    updatedAt: now,
  };

  try {
    await updateDoc(doc(db, 'donations', donation.id), updates);
    if (isApproved && matchedMutation?.id && !matchedMutation.isLocal) {
      await updateDoc(doc(db, 'bank_mutations', matchedMutation.id), {
        matchedDonationId: donation.id,
        matchedRegNo: donation.regNo,
      });
    }
    await writeAuditLog({
      action: isApproved ? 'VERIFY_DONATION' : 'REJECT_DONATION',
      entityType: 'donation',
      entityId: donation.id,
      regNo: donation.regNo,
      actor,
      summary: isApproved
        ? `SAH ${donation.regNo} (Rp ${Number(donation.totalAmount).toLocaleString('id-ID')}) · ${bszNumber}`
        : `TOLAK ${donation.regNo} — ${String(reason || '').trim()}`,
    });
    return { bszNumber };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `donations/${donation.id}`);
  }
}

export async function importBankMutationsToDb(rows, existingMutations, actor) {
  const existingSet = new Set(existingMutations.map((m) => m.fingerprint));
  const freshRows = rows.filter((r) => !existingSet.has(r.fingerprint));
  if (freshRows.length === 0) {
    return { added: 0, skippedDuplicates: rows.length };
  }

  const now = new Date().toISOString();
  try {
    // Batch write in chunks of 400
    for (let i = 0; i < freshRows.length; i += 400) {
      const batch = writeBatch(db);
      for (const r of freshRows.slice(i, i + 400)) {
        const ref = doc(collection(db, 'bank_mutations'));
        batch.set(ref, {
          bank: r.bank,
          mutationDate: r.mutationDate,
          amount: Number(r.amount),
          description: r.description,
          fingerprint: r.fingerprint,
          matchedDonationId: '',
          matchedRegNo: '',
          uploadedByUid: actor.uid,
          uploadedByName: actor.name,
          uploadedAt: now,
        });
      }
      await batch.commit();
    }

    await writeAuditLog({
      action: 'IMPORT_CSV',
      entityType: 'bank_mutations',
      entityId: freshRows[0].bank,
      actor,
      summary: `Impor CSV mutasi ${freshRows[0].bank}: ${freshRows.length} baris kredit baru (${rows.length - freshRows.length} duplikat dilewati)`,
    });

    return { added: freshRows.length, skippedDuplicates: rows.length - freshRows.length };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'bank_mutations');
  }
}

export async function saveAppSettings(nextSettings, actor) {
  const startDate = String(nextSettings.periodStartDate || DEFAULT_APP_SETTINGS.periodStartDate).trim().slice(0, 10);
  const endDate = String(nextSettings.periodEndDate || DEFAULT_APP_SETTINGS.periodEndDate).trim().slice(0, 10);
  const isoRe = /^\d{4}-\d{2}-\d{2}$/;
  if (!isoRe.test(startDate) || !isoRe.test(endDate)) {
    throw new Error('Format tanggal mulai dan tanggal selesai periode tidak valid.');
  }
  if (startDate > endDate) {
    throw new Error('Tanggal selesai periode harus sama dengan atau setelah tanggal mulai periode.');
  }
  const now = new Date().toISOString();
  const payload = {
    ...nextSettings,
    periodStartDate: startDate,
    periodEndDate: endDate,
    targetAmount: Number(nextSettings.targetAmount) || 6000000,
    zakatFitrahPerJiwa: Number(nextSettings.zakatFitrahPerJiwa) || 45000,
    nisabEmas: Number(nextSettings.nisabEmas) || 119000000,
    updatedAt: now,
    updatedBy: actor.name,
  };
  try {
    await setDoc(doc(db, 'app_settings', 'main'), payload);
    await writeAuditLog({
      action: 'UPDATE_SETTINGS',
      entityType: 'app_settings',
      entityId: 'main',
      actor,
      summary: `Perbarui Master Data · Target Rp ${payload.targetAmount.toLocaleString('id-ID')} · Periode ${startDate} s/d ${endDate}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'app_settings/main');
  }
}

export async function updateUserByAdmin(targetUser, updates, actor) {
  const now = new Date().toISOString();
  const cleanName = String(updates.name || '').trim().slice(0, 120);
  if (!cleanName) throw new Error('Nama pengguna tidak boleh kosong.');
  const cleanAmilId =
    normalizeRelawanId(updates.amilId).slice(0, 40) || String(updates.amilId || '').trim().slice(0, 40);
  if (!cleanAmilId) throw new Error('ID Relawan tidak boleh kosong.');
  const cluster = updates.cluster === 'Salimah' ? 'Salimah' : 'Umum';
  const salimahPd = normalizeSalimahPd(cluster, updates.salimahPd);
  const cleanProda = normalizeDomisiliName(updates.proda || targetUser.proda || 'Kota Pangkal Pinang').slice(0, 60);
  const payload = {
    name: cleanName,
    role: updates.role,
    proda: cleanProda,
    cluster,
    salimahPd,
    amilId: cleanAmilId,
    active: Boolean(updates.active),
    idStatus: 'verified',
    requestedAmilId: '',
    requestedProda: '',
    requestedCluster: '',
    requestedSalimahPd: '',
    requestNote: '',
    requestedAt: '',
    updatedAt: now,
  };
  if (isBootstrapAdminProfile(actor)) {
    if (updates.role !== 'admin') {
      if (targetUser.canViewRelawanNames === true || updates.canViewRelawanNames !== undefined) {
        payload.canViewRelawanNames = false;
      }
    } else if (typeof updates.canViewRelawanNames === 'boolean') {
      payload.canViewRelawanNames = updates.canViewRelawanNames;
    }
  }
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), payload);
    const emailLower = String(targetUser.email || '').trim().toLowerCase();
    if (emailLower) {
      await deleteDoc(doc(db, 'staff_invites', emailLower)).catch(() => {});
    }
    await writeAuditLog({
      action: 'UPDATE_USER',
      entityType: 'user',
      entityId: targetUser.uid,
      actor,
      summary: `Ubah akun ${targetUser.email}: role=${payload.role}, proda=${payload.proda}, klaster=${cluster}${salimahPd ? ` (${salimahPd})` : ''}, aktif=${payload.active ? 'ya' : 'tidak'}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function updateOwnPhoneAndName(uid, { name, phone }) {
  try {
    await updateDoc(doc(db, 'users', uid), {
      name: name.trim().slice(0, 120),
      phone: String(phone || '').replace(/\D/g, '').slice(0, 30),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export function subscribeStaffInvites(onData) {
  return onSnapshot(
    collection(db, 'staff_invites'),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'staff_invites')
  );
}

export async function upsertStaffInvite(input, existingUsers, actor, prodaList) {
  const emailLower = String(input.email || '').trim().toLowerCase().slice(0, 180);
  if (!emailLower || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower)) {
    throw new Error('Masukkan alamat email Google yang valid.');
  }
  const now = new Date().toISOString();
  const proda = normalizeDomisiliName(input.proda || 'Kota Pangkal Pinang');
  const amilId = (input.amilId || '').trim().slice(0, 40) || generateAmilId(proda, prodaList);
  const name = (input.name || emailLower.split('@')[0]).trim().slice(0, 120);
  const role = input.role || 'keuangan';
  const cluster = input.cluster === 'Salimah' ? 'Salimah' : 'Umum';
  const salimahPd = normalizeSalimahPd(cluster, input.salimahPd);

  // If this email already has a user document, update it directly too
  const existingUser = (existingUsers || []).find(
    (u) => String(u.email || '').toLowerCase() === emailLower
  );
  if (existingUser) {
    await updateUserByAdmin(
      existingUser,
      { name, role, proda, amilId, cluster, salimahPd, active: true },
      actor
    );
    return { mode: 'updated_existing', email: emailLower, role };
  }

  const ref = doc(db, 'staff_invites', emailLower);
  try {
    const existingInvite = await getDoc(ref);
    const createdAt = existingInvite.exists() ? existingInvite.data().createdAt || now : now;
    const createdByUid = existingInvite.exists() ? existingInvite.data().createdByUid || actor.uid : actor.uid;
    const createdByName = existingInvite.exists() ? existingInvite.data().createdByName || actor.name : actor.name;

    await setDoc(ref, {
      email: emailLower,
      name,
      role,
      proda,
      amilId,
      cluster,
      salimahPd,
      active: true,
      createdByUid,
      createdByName,
      createdAt,
      updatedAt: now,
    });

    await writeAuditLog({
      action: 'UPSERT_INVITE',
      entityType: 'staff_invites',
      entityId: emailLower,
      actor,
      summary: `Pra-registrasi ${emailLower} (${name}) sebagai ${role} · Domisili ${proda} · Klaster ${cluster}${salimahPd ? ` (${salimahPd})` : ''}`,
    });
    return { mode: 'invited', email: emailLower, role };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staff_invites/${emailLower}`);
  }
}

export async function deleteStaffInvite(invite, actor) {
  const emailKey = String(invite.email || invite.id).toLowerCase();
  try {
    await deleteDoc(doc(db, 'staff_invites', emailKey));
    await writeAuditLog({
      action: 'DELETE_INVITE',
      entityType: 'staff_invites',
      entityId: emailKey,
      actor,
      summary: `Hapus pra-registrasi ${emailKey} (${invite.role})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `staff_invites/${emailKey}`);
  }
}

export async function getDonationProof(donationId) {
  try {
    const snap = await getDoc(doc(db, 'donation_proofs', donationId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...snap.data() };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `donation_proofs/${donationId}`);
  }
}

export async function fetchAllDonationProofs() {
  try {
    const snap = await getDocs(collection(db, 'donation_proofs'));
    const map = {};
    snap.docs.forEach((d) => {
      map[d.id] = { id: d.id, ...d.data() };
    });
    return map;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'donation_proofs');
  }
}

export async function pruneVerifiedProofsBefore(cutoffDate, donations, actor) {
  const eligible = (donations || []).filter(
    (d) =>
      d.status === 'verified' &&
      d.hasProofDoc === true &&
      d.donationDate &&
      String(d.donationDate) <= String(cutoffDate)
  );
  if (eligible.length === 0) {
    return { deletedCount: 0, freedBytes: 0 };
  }

  try {
    const existingProofsMap = await fetchAllDonationProofs();
    const toDelete = eligible.filter((d) => Boolean(existingProofsMap[d.id]));
    if (toDelete.length === 0) {
      return { deletedCount: 0, freedBytes: 0 };
    }

    let freedBytes = 0;
    // Keep <= 6 deletions per batch so promoted Admins stay well under Firestore's 20 exists()/get() rule-read limit per batch
    for (let i = 0; i < toDelete.length; i += 6) {
      const batch = writeBatch(db);
      for (const d of toDelete.slice(i, i + 6)) {
        const proof = existingProofsMap[d.id];
        freedBytes += Number(proof?.sizeBytes || proof?.imageData?.length || 0);
        batch.delete(doc(db, 'donation_proofs', d.id));
      }
      await batch.commit();
    }

    await writeAuditLog({
      action: 'PRUNE_PROOFS',
      entityType: 'donation_proofs',
      entityId: cutoffDate,
      actor,
      summary: `Bersihkan ${toDelete.length} foto bukti arsip SAH <= ${cutoffDate} (~${(freedBytes / (1024 * 1024)).toFixed(2)} MB dibebaskan)`,
    });

    return { deletedCount: toDelete.length, freedBytes };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'donation_proofs');
  }
}

export async function submitRelawanIdRequest(
  uid,
  { name, phone, requestedAmilId, requestedProda, requestedCluster, requestedSalimahPd, requestNote }
) {
  const cleanName = String(name || '').trim().slice(0, 120);
  if (!cleanName) throw new Error('Nama lengkap wajib diisi.');
  const cleanProda = normalizeDomisiliName(requestedProda || '').slice(0, 60);
  if (!cleanProda) throw new Error('Asal domisili wajib dipilih.');

  const normalizedId = normalizeRelawanId(requestedAmilId);
  if (normalizedId && !RELAWAN_ID_REGEX.test(normalizedId)) {
    throw new Error('Format ID Relawan hanya boleh huruf, angka, garis bawah (_), atau tanda hubung (-) minimal 2 karakter.');
  }
  const cleanCluster = requestedCluster === 'Salimah' ? 'Salimah' : 'Umum';
  const cleanSalimahPd = normalizeSalimahPd(cleanCluster, requestedSalimahPd);
  if (cleanCluster === 'Salimah' && !cleanSalimahPd) {
    throw new Error('Untuk anggota Salimah, silakan pilih Salimah Bangka Belitung/PD Anda.');
  }

  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'users', uid), {
      name: cleanName,
      phone: String(phone || '').replace(/\D/g, '').slice(0, 30),
      idStatus: 'pending_approval',
      requestedAmilId: normalizedId,
      requestedProda: cleanProda,
      requestedCluster: cleanCluster,
      requestedSalimahPd: cleanSalimahPd,
      requestNote: String(requestNote || '').trim().slice(0, 200),
      requestedAt: now,
      updatedAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export function subscribeRelawanRoster(onData) {
  return onSnapshot(
    collection(db, 'relawan_roster'),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => String(a.relawanId || a.id).localeCompare(String(b.relawanId || b.id)));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'relawan_roster')
  );
}

export async function ensureRelawanRosterSeeded(actor, forceSyncMissing = false) {
  try {
    let existingSet = new Set();
    if (forceSyncMissing) {
      const allSnap = await getDocs(collection(db, 'relawan_roster'));
      existingSet = new Set(allSnap.docs.map((d) => d.id));
    } else {
      const checkSnap = await getDocs(query(collection(db, 'relawan_roster'), limit(1)));
      if (!checkSnap.empty) {
        return { seeded: 0, alreadySeeded: true };
      }
    }

    const toCreate = SEED_RELAWAN_IDS.filter((id) => !existingSet.has(id));
    if (toCreate.length === 0) {
      return { seeded: 0, alreadySeeded: true };
    }

    const now = new Date().toISOString();
    for (let i = 0; i < toCreate.length; i += 250) {
      const batch = writeBatch(db);
      for (const relawanId of toCreate.slice(i, i + 250)) {
        batch.set(doc(db, 'relawan_roster', relawanId), {
          relawanId,
          label: '',
          proda: '',
          cluster: 'Umum',
          salimahPd: '',
          status: 'available',
          linkedUid: '',
          linkedEmail: '',
          linkedName: '',
          source: 'excel_seed',
          createdAt: now,
          updatedAt: now,
        });
      }
      await batch.commit();
    }

    await writeAuditLog({
      action: 'SEED_RELAWAN_ROSTER',
      entityType: 'relawan_roster',
      entityId: 'NPT_Abang_Seperadik',
      actor,
      summary: `Inject ${toCreate.length} ID Relawan resmi dari NPT_Abang_Seperadik.xlsx ke database`,
    });

    return { seeded: toCreate.length, alreadySeeded: false };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'relawan_roster');
  }
}

export async function upsertRelawanRosterItem(input, existingRoster, existingUsers, actor, prodaList) {
  const relawanId = normalizeRelawanId(input.relawanId);
  if (!RELAWAN_ID_REGEX.test(relawanId)) {
    throw new Error('ID Relawan wajib 2-40 karakter (huruf/angka, contoh: AAS01 atau MIL01).');
  }

  const emailLower = String(input.email || '').trim().toLowerCase().slice(0, 180);
  const label = String(input.label || '').trim().slice(0, 120);
  const rawProda = String(input.proda || '').trim();
  const proda = rawProda ? normalizeDomisiliName(rawProda).slice(0, 60) : '';
  const role = input.role || 'relawan';
  const cluster = input.cluster === 'Salimah' ? 'Salimah' : 'Umum';
  const salimahPd = normalizeSalimahPd(cluster, input.salimahPd);
  const now = new Date().toISOString();

  const existing = (existingRoster || []).find((r) => r.relawanId === relawanId);
  if (
    emailLower &&
    existing &&
    existing.status === 'linked' &&
    existing.linkedEmail &&
    existing.linkedEmail !== emailLower
  ) {
    throw new Error(`ID ${relawanId} sudah tertaut ke ${existing.linkedEmail}.`);
  }

  // If email is provided, also pre-register / update the user account
  let matchedUid = existing?.linkedUid || '';
  if (emailLower) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower)) {
      throw new Error('Format alamat email Google tidak valid.');
    }
    const existingUser = (existingUsers || []).find(
      (u) => String(u.email || '').toLowerCase() === emailLower
    );
    matchedUid = existingUser?.uid || '';
    await upsertStaffInvite(
      {
        email: emailLower,
        name: label || emailLower.split('@')[0],
        role,
        proda: proda || 'Kota Pangkal Pinang',
        amilId: relawanId,
        cluster,
        salimahPd,
      },
      existingUsers,
      actor,
      prodaList
    );
  }

  const ref = doc(db, 'relawan_roster', relawanId);
  const isLinked = Boolean(emailLower) || existing?.status === 'linked';
  const payload = {
    relawanId,
    label: label || existing?.label || '',
    proda: proda || existing?.proda || '',
    cluster,
    salimahPd,
    status: isLinked ? 'linked' : 'available',
    linkedUid: emailLower ? matchedUid : existing?.linkedUid || '',
    linkedEmail: emailLower || existing?.linkedEmail || '',
    linkedName: emailLower ? (label || emailLower.split('@')[0]) : existing?.linkedName || '',
    source: existing?.source || 'manual',
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  try {
    await setDoc(ref, payload);
    await writeAuditLog({
      action: 'UPSERT_RELAWAN_ROSTER',
      entityType: 'relawan_roster',
      entityId: relawanId,
      actor,
      summary: emailLower
        ? `Tambahkan & tautkan ID ${relawanId} ke ${emailLower} (${role}, Klaster ${cluster}${salimahPd ? ` - ${salimahPd}` : ''})`
        : `Tambahkan ID Relawan ${relawanId} ke Master Roster (Klaster ${cluster}${salimahPd ? ` - ${salimahPd}` : ''})`,
    });
    return { relawanId, linked: isLinked };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `relawan_roster/${relawanId}`);
  }
}

export async function toggleRelawanRosterCluster(item, actor) {
  const nextCluster = item.cluster === 'Salimah' ? 'Umum' : 'Salimah';
  const nextSalimahPd = nextCluster === 'Salimah' ? (item.salimahPd || SALIMAH_PD_LIST[0]) : '';
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'relawan_roster', item.relawanId), {
      cluster: nextCluster,
      salimahPd: nextSalimahPd,
      updatedAt: now,
    });
    if (item.status === 'linked' && item.linkedUid) {
      batch.update(doc(db, 'users', item.linkedUid), {
        cluster: nextCluster,
        salimahPd: nextSalimahPd,
        updatedAt: now,
      });
    } else if (item.status === 'linked' && item.linkedEmail) {
      const inviteRef = doc(db, 'staff_invites', String(item.linkedEmail).toLowerCase());
      const inviteSnap = await getDoc(inviteRef);
      if (inviteSnap.exists()) {
        batch.update(inviteRef, {
          cluster: nextCluster,
          salimahPd: nextSalimahPd,
          updatedAt: now,
        });
      }
    }
    await batch.commit();
    await writeAuditLog({
      action: 'UPSERT_RELAWAN_ROSTER',
      entityType: 'relawan_roster',
      entityId: item.relawanId,
      actor,
      summary: `Ubah klaster ID ${item.relawanId} menjadi ${nextCluster}${nextSalimahPd ? ` (${nextSalimahPd})` : ''}`,
    });
    return { cluster: nextCluster, salimahPd: nextSalimahPd };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `relawan_roster/${item.relawanId}`);
  }
}

export async function updateRelawanRosterSalimahPd(item, nextPd, actor) {
  const cleanPd = normalizeSalimahPd('Salimah', nextPd);
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'relawan_roster', item.relawanId), {
      cluster: 'Salimah',
      salimahPd: cleanPd,
      updatedAt: now,
    });
    if (item.status === 'linked' && item.linkedUid) {
      batch.update(doc(db, 'users', item.linkedUid), {
        cluster: 'Salimah',
        salimahPd: cleanPd,
        updatedAt: now,
      });
    } else if (item.status === 'linked' && item.linkedEmail) {
      const inviteRef = doc(db, 'staff_invites', String(item.linkedEmail).toLowerCase());
      const inviteSnap = await getDoc(inviteRef);
      if (inviteSnap.exists()) {
        batch.update(inviteRef, {
          cluster: 'Salimah',
          salimahPd: cleanPd,
          updatedAt: now,
        });
      }
    }
    await batch.commit();
    await writeAuditLog({
      action: 'UPSERT_RELAWAN_ROSTER',
      entityType: 'relawan_roster',
      entityId: item.relawanId,
      actor,
      summary: `Atur Salimah PD untuk ID ${item.relawanId} -> ${cleanPd || 'Belum ditentukan'}`,
    });
    return cleanPd;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `relawan_roster/${item.relawanId}`);
  }
}

export async function importRelawanRosterBatch(entries, existingRoster, actor) {
  const existingMap = new Map((existingRoster || []).map((r) => [r.relawanId, r]));
  const fresh = (entries || []).filter((e) => RELAWAN_ID_REGEX.test(e.relawanId) && !existingMap.has(e.relawanId));

  if (fresh.length === 0) {
    return { added: 0, skipped: (entries || []).length };
  }

  const now = new Date().toISOString();
  try {
    for (let i = 0; i < fresh.length; i += 250) {
      const batch = writeBatch(db);
      for (const item of fresh.slice(i, i + 250)) {
        const cluster = item.cluster === 'Salimah' ? 'Salimah' : 'Umum';
        const salimahPd = normalizeSalimahPd(cluster, item.salimahPd);
        batch.set(doc(db, 'relawan_roster', item.relawanId), {
          relawanId: item.relawanId,
          label: String(item.label || '').slice(0, 120),
          proda: String(item.proda || '').slice(0, 60),
          cluster,
          salimahPd,
          status: 'available',
          linkedUid: '',
          linkedEmail: '',
          linkedName: '',
          source: 'excel_import',
          createdAt: now,
          updatedAt: now,
        });
      }
      await batch.commit();
    }

    await writeAuditLog({
      action: 'IMPORT_RELAWAN_ROSTER',
      entityType: 'relawan_roster',
      entityId: `batch_${fresh.length}`,
      actor,
      summary: `Impor Excel/CSV ID Relawan: ${fresh.length} ID baru ditambahkan (${(entries || []).length - fresh.length} sudah ada dilewati)`,
    });

    return { added: fresh.length, skipped: (entries || []).length - fresh.length };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'relawan_roster');
  }
}

export async function deleteRelawanRosterItem(item, actor) {
  if (item.status !== 'available') {
    throw new Error('ID yang sudah tertaut ke pengguna tidak dapat dihapus.');
  }
  try {
    await deleteDoc(doc(db, 'relawan_roster', item.relawanId));
    await writeAuditLog({
      action: 'DELETE_RELAWAN_ROSTER',
      entityType: 'relawan_roster',
      entityId: item.relawanId,
      actor,
      summary: `Hapus ID Relawan ${item.relawanId} dari Master Roster`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `relawan_roster/${item.relawanId}`);
  }
}

export async function approveRelawanIdRequest(
  targetUser,
  { amilId, proda, role, name, cluster, salimahPd },
  existingRoster,
  actor
) {
  const finalId = normalizeRelawanId(amilId);
  if (!RELAWAN_ID_REGEX.test(finalId)) {
    throw new Error('ID Relawan wajib 2-40 karakter huruf/angka (contoh: AAS01 atau MIL01).');
  }
  const finalProda = normalizeDomisiliName(proda || targetUser.requestedProda || targetUser.proda || 'Kota Pangkal Pinang').slice(0, 60);
  const finalName = String(
    name || targetUser.name || String(targetUser.email || '').split('@')[0] || finalId
  ).trim().slice(0, 120);
  const finalRole = role || targetUser.role || 'relawan';
  const existingRosterDoc = (existingRoster || []).find((r) => r.relawanId === finalId);
  const finalCluster =
    cluster === 'Salimah' || cluster === 'Umum'
      ? cluster
      : existingRosterDoc?.cluster === 'Salimah' || targetUser.requestedCluster === 'Salimah'
      ? 'Salimah'
      : 'Umum';
  const finalSalimahPd = normalizeSalimahPd(
    finalCluster,
    salimahPd || existingRosterDoc?.salimahPd || targetUser.requestedSalimahPd || ''
  );

  if (
    existingRosterDoc &&
    existingRosterDoc.status === 'linked' &&
    existingRosterDoc.linkedUid &&
    existingRosterDoc.linkedUid !== targetUser.uid
  ) {
    throw new Error(
      `ID ${finalId} sudah terpakai oleh ${existingRosterDoc.linkedName || existingRosterDoc.linkedEmail}. Pilih ID lain.`
    );
  }

  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUser.uid), {
      name: finalName,
      amilId: finalId,
      proda: finalProda,
      role: finalRole,
      cluster: finalCluster,
      salimahPd: finalSalimahPd,
      active: true,
      idStatus: 'verified',
      requestedAmilId: '',
      requestedProda: '',
      requestedCluster: '',
      requestedSalimahPd: '',
      requestNote: '',
      requestedAt: '',
      updatedAt: now,
    });

    const isExemptCode = isTargetExemptRelawan(finalId);
    if (!isExemptCode) {
      batch.set(doc(db, 'relawan_roster', finalId), {
        relawanId: finalId,
        label: existingRosterDoc?.label || finalName,
        proda: finalProda,
        cluster: finalCluster,
        salimahPd: finalSalimahPd,
        status: 'linked',
        linkedUid: targetUser.uid,
        linkedEmail: String(targetUser.email || '').toLowerCase(),
        linkedName: finalName,
        source: existingRosterDoc?.source || 'approval',
        createdAt: existingRosterDoc?.createdAt || now,
        updatedAt: now,
      });
    }

    await batch.commit();

    await writeAuditLog({
      action: 'APPROVE_RELAWAN_ID',
      entityType: 'user',
      entityId: targetUser.uid,
      actor,
      summary: `Setujui aktivasi ${targetUser.email} -> ID ${finalId} (${finalRole}, Domisili ${finalProda}, Klaster ${finalCluster}${finalSalimahPd ? ` - ${finalSalimahPd}` : ''})${
        isExemptCode ? ' [Non-target AMIL-]' : existingRosterDoc ? '' : ' [ID baru dibuat]'
      }`,
    });
    return {
      finalId,
      createdNewRoster: !isExemptCode && !existingRosterDoc,
      isTargetExempt: isExemptCode,
      cluster: finalCluster,
      salimahPd: finalSalimahPd,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${targetUser.uid}`);
  }
}

export async function rejectRelawanIdRequest(targetUser, reason, actor) {
  const cleanReason = String(reason || '').trim().slice(0, 160);
  if (!cleanReason) throw new Error('Alasan penolakan wajib diisi agar relawan tahu perbaikannya.');
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      idStatus: 'unclaimed',
      requestedAmilId: '',
      requestedCluster: '',
      requestedSalimahPd: '',
      requestNote: `Ditolak Admin: ${cleanReason}`.slice(0, 200),
      requestedAt: '',
      updatedAt: now,
    });
    await writeAuditLog({
      action: 'REJECT_RELAWAN_ID',
      entityType: 'user',
      entityId: targetUser.uid,
      actor,
      summary: `Tolak pengajuan ID ${targetUser.email} (${targetUser.requestedAmilId || 'tanpa ID'}): ${cleanReason}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

async function deleteDocRefsInBatches(refs) {
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(db);
    refs.slice(i, i + 400).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

export async function resetTestData({ includeTestUsers = false } = {}, actor) {
  const actorEmail = String(actor?.email || '').toLowerCase();
  if (actorEmail !== BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Reset data uji coba hanya dapat dijalankan oleh Pemilik Utama.');
  }

  try {
    // 1. Delete proofs first, then donations, donors, and bank mutations
    const [proofsSnap, donationsSnap, donorsSnap, mutationsSnap] = await Promise.all([
      getDocs(collection(db, 'donation_proofs')),
      getDocs(collection(db, 'donations')),
      getDocs(collection(db, 'donors')),
      getDocs(collection(db, 'bank_mutations')),
    ]);

    await deleteDocRefsInBatches(proofsSnap.docs.map((d) => d.ref));
    await deleteDocRefsInBatches(donationsSnap.docs.map((d) => d.ref));
    await deleteDocRefsInBatches(donorsSnap.docs.map((d) => d.ref));
    await deleteDocRefsInBatches(mutationsSnap.docs.map((d) => d.ref));

    let deletedUsersCount = 0;
    let unlinkedRosterCount = 0;

    // 2. Optionally delete non-admin test user accounts, their stale invites, & unlink their Relawan Roster IDs
    if (includeTestUsers) {
      const [usersSnap, rosterSnap, invitesSnap] = await Promise.all([
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'relawan_roster')),
        getDocs(collection(db, 'staff_invites')),
      ]);

      const testUsers = usersSnap.docs.filter((d) => {
        const data = d.data() || {};
        const emailLower = String(data.email || '').toLowerCase();
        return (
          d.id !== actor.uid &&
          data.role !== 'admin' &&
          emailLower !== BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
        );
      });

      const deletedUidSet = new Set(testUsers.map((d) => d.id));
      const deletedEmailSet = new Set(
        testUsers.map((d) => String(d.data()?.email || '').toLowerCase()).filter(Boolean)
      );

      if (testUsers.length > 0) {
        await deleteDocRefsInBatches(testUsers.map((d) => d.ref));
        deletedUsersCount = testUsers.length;

        const invitesToDelete = invitesSnap.docs.filter((d) =>
          deletedEmailSet.has(String(d.id || d.data()?.email || '').toLowerCase())
        );
        if (invitesToDelete.length > 0) {
          await deleteDocRefsInBatches(invitesToDelete.map((d) => d.ref));
        }

        const now = new Date().toISOString();
        const rosterToUnlink = rosterSnap.docs.filter((d) => {
          const r = d.data() || {};
          return (
            r.status === 'linked' &&
            (deletedUidSet.has(r.linkedUid) ||
              deletedEmailSet.has(String(r.linkedEmail || '').toLowerCase()))
          );
        });

        for (let i = 0; i < rosterToUnlink.length; i += 400) {
          const batch = writeBatch(db);
          rosterToUnlink.slice(i, i + 400).forEach((d) => {
            batch.update(d.ref, {
              status: 'available',
              linkedUid: '',
              linkedEmail: '',
              linkedName: '',
              updatedAt: now,
            });
          });
          await batch.commit();
        }
        unlinkedRosterCount = rosterToUnlink.length;
      }
    }

    const counts = {
      proofs: proofsSnap.size,
      donations: donationsSnap.size,
      donors: donorsSnap.size,
      mutations: mutationsSnap.size,
      users: deletedUsersCount,
      unlinkedRoster: unlinkedRosterCount,
    };

    await writeAuditLog({
      action: 'RESET_TEST_DATA',
      entityType: 'app_settings',
      entityId: 'reset_test_data',
      actor,
      summary: `Reset data uji coba: ${counts.donations} transaksi, ${counts.proofs} foto, ${counts.donors} donatur, ${counts.mutations} mutasi bank${
        includeTestUsers
          ? `, ${counts.users} akun non-admin (${counts.unlinkedRoster} ID kembali Tersedia)`
          : ''
      }`,
    });

    return counts;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'reset_test_data');
  }
}

export function subscribeRelawanIdentities(onData) {
  return onSnapshot(
    collection(db, 'relawan_identities'),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => String(a.relawanId || a.id).localeCompare(String(b.relawanId || b.id)));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'relawan_identities')
  );
}

export async function upsertRelawanIdentity(input, existingIdentities, actor) {
  if (!isBootstrapAdminProfile(actor)) {
    throw new Error('Hanya Pemilik Utama (Admin Livio) yang dapat mengelola daftar nama asli ID Relawan.');
  }
  const relawanId = normalizeRelawanId(input.relawanId);
  if (!RELAWAN_ID_REGEX.test(relawanId)) {
    throw new Error('ID Relawan wajib 2-40 karakter huruf/angka (contoh: AAS01 atau MIL01).');
  }
  const realName = String(input.realName || '').trim().slice(0, 120);
  if (!realName) {
    throw new Error('Nama asli relawan wajib diisi.');
  }
  const note = String(input.note || '').trim().slice(0, 200);
  const existing = (existingIdentities || []).find((x) => x.relawanId === relawanId);
  const now = new Date().toISOString();

  const payload = {
    relawanId,
    realName,
    note,
    updatedByUid: actor.uid,
    updatedByName: String(actor.name || '').slice(0, 120),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'relawan_identities', relawanId), payload);
    // Intentionally omit realName from audit summary so non-authorized admins cannot read secret names from audit_logs
    await writeAuditLog({
      action: 'UPSERT_RELAWAN_IDENTITY',
      entityType: 'relawan_identities',
      entityId: relawanId,
      actor,
      summary: existing
        ? `Perbarui data nama asli (rahasia) untuk ID ${relawanId}`
        : `Tambahkan data nama asli (rahasia) untuk ID ${relawanId}`,
    });
    return { relawanId, updated: Boolean(existing) };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `relawan_identities/${relawanId}`);
  }
}

export async function importRelawanIdentitiesBatch(entries, existingIdentities, actor) {
  if (!isBootstrapAdminProfile(actor)) {
    throw new Error('Hanya Pemilik Utama (Admin Livio) yang dapat mengimpor daftar nama asli ID Relawan.');
  }
  const valid = (entries || []).filter(
    (e) => RELAWAN_ID_REGEX.test(e.relawanId) && String(e.realName || '').trim().length > 0
  );
  if (valid.length === 0) {
    return { added: 0, updated: 0 };
  }

  const existingMap = new Map((existingIdentities || []).map((x) => [x.relawanId, x]));
  const now = new Date().toISOString();
  let added = 0;
  let updated = 0;

  try {
    for (let i = 0; i < valid.length; i += 250) {
      const batch = writeBatch(db);
      for (const item of valid.slice(i, i + 250)) {
        const prev = existingMap.get(item.relawanId);
        if (prev) updated++;
        else added++;
        batch.set(doc(db, 'relawan_identities', item.relawanId), {
          relawanId: item.relawanId,
          realName: String(item.realName).trim().slice(0, 120),
          note: String(item.note || prev?.note || '').trim().slice(0, 200),
          updatedByUid: actor.uid,
          updatedByName: String(actor.name || '').slice(0, 120),
          createdAt: prev?.createdAt || now,
          updatedAt: now,
        });
      }
      await batch.commit();
    }

    await writeAuditLog({
      action: 'IMPORT_RELAWAN_IDENTITIES',
      entityType: 'relawan_identities',
      entityId: `batch_${valid.length}`,
      actor,
      summary: `Impor Excel/CSV direktori nama asli ID Relawan: ${added} baru, ${updated} diperbarui`,
    });

    return { added, updated };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'relawan_identities');
  }
}

export async function deleteRelawanIdentity(relawanId, actor) {
  if (!isBootstrapAdminProfile(actor)) {
    throw new Error('Hanya Pemilik Utama (Admin Livio) yang dapat menghapus nama asli ID Relawan.');
  }
  const cleanId = normalizeRelawanId(relawanId);
  try {
    await deleteDoc(doc(db, 'relawan_identities', cleanId));
    await writeAuditLog({
      action: 'DELETE_RELAWAN_IDENTITY',
      entityType: 'relawan_identities',
      entityId: cleanId,
      actor,
      summary: `Hapus data nama asli (rahasia) untuk ID ${cleanId}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `relawan_identities/${cleanId}`);
  }
}

export async function setAdminRelawanNameAccess(targetUser, canView, actor) {
  if (!isBootstrapAdminProfile(actor)) {
    throw new Error('Hanya Pemilik Utama (Admin Livio) yang dapat mengatur izin lihat nama asli ID Relawan.');
  }
  if (targetUser.role !== 'admin') {
    throw new Error('Izin lihat nama asli ID Relawan hanya dapat diberikan kepada akun berperanan Admin.');
  }
  const now = new Date().toISOString();
  const nextVal = Boolean(canView);
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      canViewRelawanNames: nextVal,
      updatedAt: now,
    });
    await writeAuditLog({
      action: 'UPDATE_RELAWAN_NAME_ACCESS',
      entityType: 'user',
      entityId: targetUser.uid,
      actor,
      summary: nextVal
        ? `Berikan akses lihat nama asli ID Relawan kepada Admin ${targetUser.email}`
        : `Cabut akses lihat nama asli ID Relawan dari Admin ${targetUser.email}`,
    });
    return nextVal;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function dismissUnclaimedUser(targetUser, actor) {
  if (targetUser.role === 'admin' || targetUser.uid === actor.uid) {
    throw new Error('Akun Admin atau akun Anda sendiri tidak dapat dinonaktifkan dari daftar ini.');
  }
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      active: false,
      idStatus: 'unclaimed',
      requestedAmilId: '',
      requestedCluster: '',
      requestedSalimahPd: '',
      requestNote: 'Dinonaktifkan Admin',
      requestedAt: '',
      updatedAt: now,
    });
    await writeAuditLog({
      action: 'UPDATE_USER',
      entityType: 'user',
      entityId: targetUser.uid,
      actor,
      summary: `Nonaktifkan / tolak akun belum aktif ${targetUser.email}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function deleteUnclaimedOrPendingUser(targetUser, actor) {
  if (!isBootstrapAdminProfile(actor)) {
    throw new Error('Penghapusan permanen akun hanya dapat dilakukan oleh Pemilik Utama (Admin Livio).');
  }
  if (targetUser.role === 'admin' || targetUser.uid === actor.uid) {
    throw new Error('Akun Admin atau akun Anda sendiri tidak dapat dihapus.');
  }
  if ((targetUser.idStatus || 'verified') === 'verified') {
    throw new Error('Hanya akun yang belum teraktivasi (menunggu/belum ajukan ID) yang dapat dihapus dari antrean ini.');
  }
  try {
    await deleteDoc(doc(db, 'users', targetUser.uid));
    const emailLower = String(targetUser.email || '').trim().toLowerCase();
    if (emailLower) {
      await deleteDoc(doc(db, 'staff_invites', emailLower)).catch(() => {});
    }
    await writeAuditLog({
      action: 'UPDATE_USER',
      entityType: 'user',
      entityId: targetUser.uid,
      actor,
      summary: `Hapus permintaan / akun belum aktif ${targetUser.email}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${targetUser.uid}`);
  }
}



