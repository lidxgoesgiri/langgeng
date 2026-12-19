# Uji keputusan retensi dengan batas anggaran

Status awal: skenario sintetis sudah diuji otomatis. Belum ada peserta manusia. Panduan ini mengukur pemahaman dan kegunaan produk. Dampak retensi aktual memerlukan pengamatan terpisah.

## Pelaksanaan

Undang tiga pengelola usaha berlangganan untuk sesi individual selama 10 menit. Minta persetujuan sebelum mencatat jawaban. Gunakan kode P01 sampai P03 tanpa nama, data pelanggan, rekaman, atau identitas usaha. Simpan salinan [lembar observasi](observasi-keputusan.csv) di luar repositori publik. Berikan hanya bagian tugas kepada peserta. Peserta boleh berhenti kapan saja.

## Tugas peserta

Anda mengelola komunitas kursus bulanan. Banyak anggota berhenti pada bulan kedua. Anggaran seluruh program enam bulan sebesar Rp1.000.000. Setiap bulan, biaya program Rp2.800 per anggota yang dijangkau. Asumsikan churn relatif turun 20% pada anggota sasaran, harga tetap.

1. Sebelum membuka lab, pilih tawaran ke semua anggota, hanya saat memasuki bulan kedua, atau tunda keputusan. Jelaskan informasi yang masih diperlukan.
2. Buka [simulator Kelas Kode Akhir Pekan](https://langgeng-lab.vercel.app/lab?dataset=komunitas#simulator). Bandingkan kedua sasaran tanpa mengubah asumsi. Berapa total biaya masing-masing? Mana yang masuk anggaran?
3. Sekarang anggaran Rp10 juta dengan tujuan memaksimalkan tambahan pendapatan setelah biaya program selama 12 bulan. Pilihan mana yang Anda pertimbangkan? Mengapa?
4. Sebutkan satu alasan hasil nyata mungkin berbeda dari hasil di layar. Informasi apa yang akan Anda kumpulkan sebelum memulai program?

## Pegangan fasilitator

Catat pilihan awal tanpa mengarahkan peserta. Mulai pencatat waktu saat tautan dibuka. Hentikan setelah peserta memberi pilihan dan alasan untuk anggaran pertama. Setelah dua menit, catat jika bantuan diperlukan. Pisahkan jawaban sebelum dan sesudah bantuan. Terima keputusan menunda yang disertai alasan.

Kunci untuk data sintetis dengan mesin versi 1.2, harga tetap, margin kontribusi 100% dan penurunan churn 20%.

| Sasaran | Perkiraan biaya 6 bulan | Tambahan pendapatan setelah biaya program 12 bulan | ROI simulasi |
|---|---:|---:|---:|
| Semua | Rp9,69 juta | Rp27,38 juta | 283% |
| Bulan kedua | Rp749 ribu | Rp9,97 juta | 1.331% |

Hanya sasaran bulan kedua memenuhi batas Rp1 juta. Pada batas Rp10 juta kedua skenario masuk, dan penawaran ke semua memberi tambahan nominal lebih besar menurut model. Biaya aktual bergantung pada jumlah peserta. Efek churn masih asumsi. Margin awal 100% mengasumsikan biaya variabel nol. Biaya operasi lain belum dihitung. Catat apakah peserta memakai rekomendasi anggaran. Minta mereka menjelaskan perbedaan ROI dan kontribusi setelah biaya dengan kata-kata sendiri. Sumber angka dapat direproduksi dari [mesin](../backend/app/simulate/engine.py) dan [data demo](../frontend/src/lib/demo/data/komunitas.json).

## Cara merangkum

Laporkan jumlah peserta yang dapat menemukan kedua biaya, memilih sesuai batas pertama, membedakan ROI dari tambahan nominal, dan menyebutkan batas simulasi. Catat median waktu dan jumlah peserta yang perlu bantuan. Laporkan juga hasil yang tidak mendukung hipotesis. Jangan menghitung perubahan pilihan sebagai bukti retensi meningkat. Untuk menguji dampak, gunakan kelompok pembanding dengan periode observasi, biaya, dan hasil aktual yang disepakati sebelum uji.
