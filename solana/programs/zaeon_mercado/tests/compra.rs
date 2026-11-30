//! zaeon_mercado — o split 90/10 do curso, o item 100% pro tesouro e o recibo (PDA) por compra, no SVM local (litesvm).
//! As chamadas são montadas na mão (discriminador Anchor + dados), como o app faz em TypeScript.
use litesvm::LiteSVM;
use sha2::{Digest, Sha256};
use solana_address::Address;
use solana_instruction::{AccountMeta, Instruction};
use solana_keypair::Keypair;
use solana_message::Message;
use solana_signer::Signer;
use solana_transaction::Transaction;
use std::str::FromStr;

const PROGRAMA: &str = "9kNZtQXrRFap2qQa7Y4Ra2ML8tagkjG1yUTM9M1AFg2V";
const TESOURO: &str = "88cajtC8Chh1tbR8aMnnkqXz9sQ73kqKmypkPakRHy59";
const SISTEMA: &str = "11111111111111111111111111111111";

fn programa() -> Address { Address::from_str(PROGRAMA).unwrap() }
fn tesouro() -> Address { Address::from_str(TESOURO).unwrap() }
fn sistema() -> Address { Address::from_str(SISTEMA).unwrap() }

fn svm() -> (LiteSVM, Keypair) {
    let mut svm = LiteSVM::new();
    let so = concat!(env!("CARGO_MANIFEST_DIR"), "/../../target/deploy/zaeon_mercado.so");
    svm.add_program_from_file(programa(), so).expect("rode `anchor build` antes");
    let comprador = Keypair::new();
    svm.airdrop(&comprador.pubkey(), 10_000_000_000).unwrap();
    (svm, comprador)
}

fn disc(nome: &str) -> [u8; 8] {
    let h = Sha256::digest(format!("global:{nome}").as_bytes());
    h[..8].try_into().unwrap()
}

/// o recibo é PDA ["recibo", comprador, compra_id]
fn recibo(comprador: &Address, id: &[u8; 12]) -> Address {
    Address::find_program_address(&[b"recibo", comprador.as_ref(), id], &programa()).0
}

fn dados(nome: &str, id: &[u8; 12], total: u64) -> Vec<u8> {
    let mut d = disc(nome).to_vec();
    d.extend_from_slice(id);
    d.extend_from_slice(&total.to_le_bytes());
    d
}

fn ix_curso(comprador: &Address, autor: &Address, tes: &Address, id: &[u8; 12], total: u64) -> Instruction {
    Instruction {
        program_id: programa(),
        accounts: vec![
            AccountMeta::new(*comprador, true),
            AccountMeta::new(*autor, false),
            AccountMeta::new(*tes, false),
            AccountMeta::new(recibo(comprador, id), false),
            AccountMeta::new_readonly(sistema(), false),
        ],
        data: dados("comprar_curso", id, total),
    }
}

fn ix_item(comprador: &Address, tes: &Address, id: &[u8; 12], total: u64) -> Instruction {
    Instruction {
        program_id: programa(),
        accounts: vec![
            AccountMeta::new(*comprador, true),
            AccountMeta::new(*tes, false),
            AccountMeta::new(recibo(comprador, id), false),
            AccountMeta::new_readonly(sistema(), false),
        ],
        data: dados("comprar_item", id, total),
    }
}

fn enviar(svm: &mut LiteSVM, quem: &Keypair, ix: Instruction) -> Result<(), String> {
    let msg = Message::new(&[ix], Some(&quem.pubkey()));
    let tx = Transaction::new(&[quem], msg, svm.latest_blockhash());
    svm.send_transaction(tx).map(|_| ()).map_err(|e| format!("{:?}", e.err))
}

/// o recibo: 8 (discriminador) + comprador 32 + autor 32 + total 8 + autor_lamports 8 + zaeon_lamports 8 + tipo 1 + quando 8 + bump 1
fn ler_recibo(svm: &LiteSVM, comprador: &Address, id: &[u8; 12]) -> (Address, Address, u64, u64, u64, u8) {
    let a = svm.get_account(&recibo(comprador, id)).expect("recibo criado");
    assert_eq!(a.owner, programa());
    let d = &a.data[8..];
    let u = |i: usize| u64::from_le_bytes(d[i..i + 8].try_into().unwrap());
    (Address::try_from(&d[0..32]).unwrap(), Address::try_from(&d[32..64]).unwrap(), u(64), u(72), u(80), d[88])
}

/// o erro da instrução 0: `Custom(n)` (6000+ = os do programa; 2006 = ConstraintSeeds do Anchor)
fn erro(r: Result<(), String>, codigo: u32) {
    let e = r.expect_err("devia ser recusada");
    assert!(e.contains(&format!("Custom({codigo})")), "esperava Custom({codigo}), veio {e}");
}

const ID: [u8; 12] = [0x65, 0x4f, 0x1a, 0x2b, 0x3c, 0x4d, 0x5e, 0x6f, 0x70, 0x81, 0x92, 0xa3];

#[test]
fn curso_divide_90_10_e_grava_o_recibo() {
    let (mut svm, comprador) = svm();
    let autor = Keypair::new().pubkey();
    enviar(&mut svm, &comprador, ix_curso(&comprador.pubkey(), &autor, &tesouro(), &ID, 125_000_000)).unwrap();
    assert_eq!(svm.get_balance(&autor), Some(112_500_000));
    assert_eq!(svm.get_balance(&tesouro()), Some(12_500_000));
    let (c, a, total, la, lz, tipo) = ler_recibo(&svm, &comprador.pubkey(), &ID);
    assert_eq!((c, a, total, la, lz, tipo), (comprador.pubkey(), autor, 125_000_000, 112_500_000, 12_500_000, 0));
}

#[test]
fn total_impar_arredonda_o_autor_pra_baixo_e_a_soma_fecha() {
    let (mut svm, comprador) = svm();
    let autor = Keypair::new().pubkey();
    enviar(&mut svm, &comprador, ix_curso(&comprador.pubkey(), &autor, &tesouro(), &ID, 100_000_007)).unwrap();
    assert_eq!(svm.get_balance(&autor), Some(90_000_006));
    assert_eq!(svm.get_balance(&tesouro()), Some(10_000_001));
}

#[test]
fn item_vai_todo_pro_tesouro() {
    let (mut svm, comprador) = svm();
    enviar(&mut svm, &comprador, ix_item(&comprador.pubkey(), &tesouro(), &ID, 250_000_000)).unwrap();
    assert_eq!(svm.get_balance(&tesouro()), Some(250_000_000));
    let (c, a, total, la, lz, tipo) = ler_recibo(&svm, &comprador.pubkey(), &ID);
    assert_eq!((c, a, total, la, lz, tipo), (comprador.pubkey(), tesouro(), 250_000_000, 0, 250_000_000, 1));
}

#[test]
fn a_mesma_compra_nao_paga_duas_vezes() {
    let (mut svm, comprador) = svm();
    let autor = Keypair::new().pubkey();
    enviar(&mut svm, &comprador, ix_curso(&comprador.pubkey(), &autor, &tesouro(), &ID, 125_000_000)).unwrap();
    svm.expire_blockhash();
    assert!(enviar(&mut svm, &comprador, ix_curso(&comprador.pubkey(), &autor, &tesouro(), &ID, 125_000_000)).is_err());
    assert!(enviar(&mut svm, &comprador, ix_item(&comprador.pubkey(), &tesouro(), &ID, 1_000_000)).is_err());
    assert_eq!(svm.get_balance(&autor), Some(112_500_000));
}

#[test]
fn outro_tesouro_e_recusado() {
    let (mut svm, comprador) = svm();
    let autor = Keypair::new().pubkey();
    let falso = Keypair::new().pubkey();
    erro(enviar(&mut svm, &comprador, ix_curso(&comprador.pubkey(), &autor, &falso, &ID, 125_000_000)), 6003);
    erro(enviar(&mut svm, &comprador, ix_item(&comprador.pubkey(), &falso, &ID, 125_000_000)), 6003);
    assert_eq!(svm.get_balance(&falso), None);
}

#[test]
fn total_zero_autor_comprador_e_autor_tesouro_sao_recusados() {
    let (mut svm, comprador) = svm();
    let autor = Keypair::new().pubkey();
    erro(enviar(&mut svm, &comprador, ix_curso(&comprador.pubkey(), &autor, &tesouro(), &ID, 0)), 6000);
    erro(enviar(&mut svm, &comprador, ix_item(&comprador.pubkey(), &tesouro(), &ID, 0)), 6000);
    erro(enviar(&mut svm, &comprador, ix_curso(&comprador.pubkey(), &comprador.pubkey(), &tesouro(), &ID, 125_000_000)), 6001);
    erro(enviar(&mut svm, &comprador, ix_curso(&comprador.pubkey(), &tesouro(), &tesouro(), &ID, 125_000_000)), 6002);
}

#[test]
fn recibo_de_outra_compra_e_recusado() {
    let (mut svm, comprador) = svm();
    let autor = Keypair::new().pubkey();
    let mut ix = ix_curso(&comprador.pubkey(), &autor, &tesouro(), &ID, 125_000_000);
    ix.accounts[3] = AccountMeta::new(recibo(&comprador.pubkey(), &[9u8; 12]), false);
    erro(enviar(&mut svm, &comprador, ix), 2006);
}

#[test]
fn ninguem_toma_antes_o_recibo_da_compra_de_outro() {
    let (mut svm, vitima) = svm();
    let intruso = Keypair::new();
    svm.airdrop(&intruso.pubkey(), 10_000_000_000).unwrap();
    let autor = Keypair::new().pubkey();
    // o intruso tenta criar o recibo da vítima (mesmo id): as sementes não batem
    let mut ix = ix_curso(&intruso.pubkey(), &autor, &tesouro(), &ID, 1_000_000);
    ix.accounts[3] = AccountMeta::new(recibo(&vitima.pubkey(), &ID), false);
    erro(enviar(&mut svm, &intruso, ix), 2006);
    // pagar o mesmo id com a própria carteira só cria o recibo DELE; a vítima ainda paga a compra dela
    enviar(&mut svm, &intruso, ix_item(&intruso.pubkey(), &tesouro(), &ID, 1_000_000)).unwrap();
    enviar(&mut svm, &vitima, ix_curso(&vitima.pubkey(), &autor, &tesouro(), &ID, 125_000_000)).unwrap();
    assert_eq!(ler_recibo(&svm, &vitima.pubkey(), &ID).0, vitima.pubkey());
}
