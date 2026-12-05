# -*- coding: utf-8 -*-
"""
Script update_metaphors_database.py
Nâng cấp cơ sở dữ liệu biểu tượng thần học (Metaphors & Typology Database)
Tuân thủ Quy Tắc Nghiên Cứu Kinh Thánh 3 Thời Kỳ:
  1. Thời Kỳ Cựu Ước (Lời Hứa & Hình Bóng - Shadows & Types)
  2. Thời Kỳ Giáng Trần (Nhập Thể & Ứng Nghiệm Lần 1 - Incarnation & Fulfillment)
  3. Thời Kỳ Tái Lâm (Vinh Hiển & Hoàn Tất Đời Đời - Parousia & Consummation)
"""
import json
import os
import sys

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

metaphors_data = [
    {
        "id": "lamb_of_god",
        "title_vi": "Chiên Con Của Đức Chúa Trời (The Lamb of God)",
        "icon": "fa-dove",
        "symbol_category": "Động vật & Của Lễ Hiến Tế",
        "search_keywords": ["chiên con", "con chiên", "huyết chiên", "lễ vượt qua", "của lễ thiêu"],
        "theological_meaning": "Biểu tượng tối thượng cho Đấng Cứu Thế vô tội, hiến dâng thân mình làm của lễ chuộc tội một lần đủ cả để cứu rỗi nhân loại khỏi án phạt của sự chết.",
        "epoch_1_ot": {
            "name": "Thời Kỳ Cựu Ước",
            "phase_type": "Lời Hứa & Hình Bóng Tiên Tri (Shadows & Types)",
            "description": "Chiên con đầu lòng của A-bên đẹp lòng Đức Chúa Trời (Sáng 4:4); Con chiên đực mắc trong bụi gai thay thế Y-sác trên núi Mô-ri-a (Sáng 22:13); Huyết chiên Lễ Vượt Qua bôi trên mày cửa để thiên sứ hủy diệt vượt qua (Xuất 12:3-13); Chiên con hiến tế mỗi ngày và trong Ngày Đại Lễ Chuộc Tội (Lê-vi 16); Đấng Chịu Khổ như chiên con câm trước kẻ hớt lông (Ê-sai 53:7).",
            "passages": ["Sáng thế ký 4:4", "Sáng thế ký 22:13", "Xuất Ê-díp-tô ký 12:3-13", "Lê-vi ký 16:15", "Ê-sai 53:7"]
        },
        "epoch_2_incarnation": {
            "name": "Thời Kỳ Giáng Trần",
            "phase_type": "Nhập Thể, Thập Tự & Ứng Nghiệm (First Coming & Fulfillment)",
            "description": "Giăng Báp-tít chỉ vào Chúa Giê-xu mà làm chứng: 'Kìa, Chiên Con của Đức Chúa Trời, là Đấng cất tội lỗi thế gian đi!' (Giăng 1:29, 36); Chúa Giê-xu chịu đóng đinh đúng vào giờ dâng chiên Lễ Vượt Qua; Đấng Christ là Chiên Lễ Vượt Qua của chúng ta đã chịu hiến tế (1 Cô-rinh-tô 5:7); Được chuộc bằng huyết báu Chiên Con không tì vít (1 Phi-e-rơ 1:18-19).",
            "passages": ["Giăng 1:29", "Giăng 1:36", "1 Cô-rinh-tô 5:7", "1 Phi-e-rơ 1:18-19", "Hê-bơ-rơ 9:12-14"]
        },
        "epoch_3_parousia": {
            "name": "Thời Kỳ Tái Lâm",
            "phase_type": "Vinh Hiển Đời Đời & Hoàn Tất (Second Coming & Consummation)",
            "description": "Chiên Con đứng giữa Ngôi mở 7 ấn phán xét hoàn vũ; muôn vàn thiên sứ và muôn loài đồng quỳ lạy ca tụng Chiên Con (Khải 5:6-12); Tiệc cưới Chiên Con vinh hiển cùng Nàng Dâu tinh sạch (Khải 19:7-9); Chiên Con là Đền Thờ và là Ngọn Đèn soi sáng Giê-ru-sa-lem Mới đời đời (Khải 21:22-23; 22:1-3).",
            "passages": ["Khải huyền 5:6-12", "Khải huyền 7:17", "Khải huyền 19:7-9", "Khải huyền 21:22-23", "Khải huyền 22:1-3"]
        },
        "ot_shadow": "Của lễ chiên A-bên; Chiên đực thay Y-sác; Chiên Lễ Vượt Qua (Xuất 12); Chiên câm trước kẻ hớt lông (Ê-sai 53:7).",
        "nt_fulfillment": "Giăng 1:29 'Kìa, Chiên Con của Đức Chúa Trời'; 1 Cô-rinh-tô 5:7 Đấng Christ là Chiên Vượt Qua; 1 Phi-e-rơ 1:19 huyết báu vô tội.",
        "key_passages": ["Xuất Ê-díp-tô ký 12:1-13", "Ê-sai 53:7", "Giăng 1:29", "1 Cô-rinh-tô 5:7", "Khải huyền 5:6", "Khải huyền 19:9"],
        "hermeneutical_notes": "Quy tắc Tam Kỳ: Không được tách rời Chiên Con Lễ Vượt Qua (Cựu Ước) khỏi Đấng chịu chết trên Thập Tự Giá (Giáng Trần) và Chiên Con trị vì trên Ngai (Tái Lâm). Không đổ huyết thì không có sự tha tội (Hê-bơ-rơ 9:22)."
    },
    {
        "id": "true_vine",
        "title_vi": "Cây Nho Thật & Nhánh Nho (The True Vine)",
        "icon": "fa-seedling",
        "symbol_category": "Thực vật & Nông nghiệp Thuộc Linh",
        "search_keywords": ["cây nho", "nhánh nho", "vườn nho", "trái nho", "người trồng nho"],
        "theological_meaning": "Biểu tượng cho mối liên hiệp sống động hữu cơ giữa Đấng Christ và môn đồ. Mọi sự sống, sức mạnh và hoa quả thuộc linh đều bắt nguồn từ việc 'cứ ở trong Ngài'.",
        "epoch_1_ot": {
            "name": "Thời Kỳ Cựu Ước",
            "phase_type": "Lời Hứa & Hình Bóng Tiên Tri (Shadows & Types)",
            "description": "Dân Y-sơ-ra-ên được ví như cây nho Chúa bứng từ xứ Ai Cập đem trồng nơi đất hứa (Thi thiên 80:8-16), nhưng đã thoái hóa thành vườn nho hoang, chỉ sinh ra những trái nho rừng độc hại của sự bội nghịch (Ê-sai 5:1-7; Giê-rê-mi 2:21).",
            "passages": ["Thi thiên 80:8-16", "Ê-sai 5:1-7", "Giê-rê-mi 2:21", "Ô-sê 10:1"]
        },
        "epoch_2_incarnation": {
            "name": "Thời Kỳ Giáng Trần",
            "phase_type": "Nhập Thể, Thập Tự & Ứng Nghiệm (First Coming & Fulfillment)",
            "description": "Chúa Giê-xu tuyên bố dứt khoát: 'Ta là Cây Nho Thật, Cha Ta là người trồng nho... Ai cứ ở trong Ta và Ta trong người ấy thì sinh ra nhiều quả; vì ngoài Ta các ngươi không làm chi được' (Giăng 15:1-8). Ngài là Gốc Nho chân thật thay thế dân Y-sơ-ra-ên đã thất bại.",
            "passages": ["Giăng 15:1-11", "Rô-ma 11:16-24", "Ga-la-ti 5:22-23"]
        },
        "epoch_3_parousia": {
            "name": "Thời Kỳ Tái Lâm",
            "phase_type": "Vinh Hiển Đời Đời & Hoàn Tất (Second Coming & Consummation)",
            "description": "Trong ngày phán xét cuối cùng, những nhánh không ra quả bị chặt và quẳng vào lửa cháy; đồng thời vườn nho đất bị thiên sứ lấy liềm gặt đem ném vào thùng lớn thạnh nộ của Đức Chúa Trời (Khải 14:18-20); còn những kẻ trung tín được dự tiệc rượu nho mới trong Nước Cha (Ma-thi-ơ 26:29).",
            "passages": ["Ma-thi-ơ 26:29", "Khải huyền 14:18-20", "Khải huyền 19:15"]
        },
        "ot_shadow": "Y-sơ-ra-ên là cây nho Chúa trồng nhưng biến thành nho hoang (Thi thiên 80; Ê-sai 5:1-7).",
        "nt_fulfillment": "Chúa Giê-xu: 'Ta là Cây Nho Thật' (Giăng 15:1-8); Tháp nhánh ô-li-ve hoang vào gốc (Rô-ma 11).",
        "key_passages": ["Thi thiên 80:8-16", "Ê-sai 5:1-7", "Giăng 15:1-11", "Rô-ma 11:16-24", "Khải huyền 14:18-20"],
        "hermeneutical_notes": "Chữ 'Thật' (Alēthinos trong tiếng Hy Lạp) đối lập với cây nho cũ Y-sơ-ra-ên. Sự cứu rỗi đòi hỏi sự hiệp nhất bản thể với Đấng Christ chứ không chỉ là gia nhập tôn giáo hình thức."
    },
    {
        "id": "bread_of_life",
        "title_vi": "Bánh Sự Sống & Ma-na (Bread of Life)",
        "icon": "fa-wheat-awn",
        "symbol_category": "Thực phẩm & Dưỡng chất Thuộc Linh",
        "search_keywords": ["bánh sự sống", "ma-na", "bánh trần thiết", "bánh từ trời", "ăn thịt ta"],
        "theological_meaning": "Nguồn dinh dưỡng tâm linh nuôi dưỡng linh hồn cho cõi vĩnh hằng, đáp ứng cơn đói khát sâu thẳm nhất của hữu thể con người.",
        "epoch_1_ot": {
            "name": "Thời Kỳ Cựu Ước",
            "phase_type": "Lời Hứa & Hình Bóng Tiên Tri (Shadows & Types)",
            "description": "Bánh Ma-na từ trời rơi xuống nuôi hàng triệu dân Y-sơ-ra-ên suốt 40 năm trong sa mạc cằn cỗi (Xuất 16); 12 ổ bánh trần thiết luôn đặt trước mặt Đức Chúa Trời trong Nơi Thánh tượng trưng cho sự tiếp trợ đời đời (Lê-vi 24:5-9; Phục truyền 8:3).",
            "passages": ["Xuất Ê-díp-tô ký 16:1-35", "Lê-vi ký 24:5-9", "Phục truyền luật lệ ký 8:3", "Thi thiên 78:24-25"]
        },
        "epoch_2_incarnation": {
            "name": "Thời Kỳ Giáng Trần",
            "phase_type": "Nhập Thể, Thập Tự & Ứng Nghiệm (First Coming & Fulfillment)",
            "description": "Chúa Giê-xu hóa bánh cho 5000 người ăn rồi tuyên bố: 'Ta là Bánh của Sự Sống; ai đến cùng Ta chẳng hề đói... Ma-na tổ phụ các ngươi ăn rồi vẫn chết, nhưng bánh này từ trời xuống, hễ ai ăn thì không hề chết' (Giăng 6:35, 48-51). Bánh Tiệc Thánh là thân thể Ngài bị tan vỡ vì chúng ta (Ma-thi-ơ 26:26).",
            "passages": ["Giăng 6:31-58", "Ma-thi-ơ 26:26-29", "1 Cô-rinh-tô 11:23-26"]
        },
        "epoch_3_parousia": {
            "name": "Thời Kỳ Tái Lâm",
            "phase_type": "Vinh Hiển Đời Đời & Hoàn Tất (Second Coming & Consummation)",
            "description": "Đấng Đắc Thắng sẽ ban cho Ma-na giấu kín trong Nước Trời (Khải 2:17); dân sự cứu chuộc sẽ không hề đói, không hề khát nữa vì Chiên Con nuôi dưỡng họ bên nguồn nước sự sống muôn đời (Khải 7:16-17).",
            "passages": ["Khải huyền 2:17", "Khải huyền 7:16-17", "Khải huyền 19:9"]
        },
        "ot_shadow": "Bánh Ma-na sa mạc (Xuất 16); Bánh trần thiết trong Đền Tạm (Lê-vi 24).",
        "nt_fulfillment": "Chúa Giê-xu: 'Ta là Bánh Sự Sống' (Giăng 6:35); Bánh thân thể trong Tiệc Thánh (1 Cô-rinh-tô 11).",
        "key_passages": ["Xuất Ê-díp-tô ký 16:1-35", "Giăng 6:31-58", "1 Cô-rinh-tô 11:23-26", "Khải huyền 2:17"],
        "hermeneutical_notes": "Ăn Bánh thiêng liêng ở đây mang nghĩa tiếp nhận và kết hợp với Đấng Christ bằng đức tin, đối chiếu từ Ma-na sa mạc (chỉ nuôi phần xác tạm thời) đến Ma-na giấu kín vĩnh cửu trong Khải Huyền."
    },
    {
        "id": "living_water",
        "title_vi": "Nước Sống & Suối Nguồn Linh Hồn (Living Water)",
        "icon": "fa-water",
        "symbol_category": "Nước & Dòng Chảy Thuộc Linh",
        "search_keywords": ["nước sống", "suối nước", "hòn đá phun nước", "sông sự sống", "khát nước"],
        "theological_meaning": "Ân điển cứu chuộc tươi mới và sự tuôn tràn của Đức Thánh Linh làm thỏa mãn cơn khát linh hồn của nhân loại.",
        "epoch_1_ot": {
            "name": "Thời Kỳ Cựu Ước",
            "phase_type": "Lời Hứa & Hình Bóng Tiên Tri (Shadows & Types)",
            "description": "Hòn đá bị đập vỡ tại Hô-rếp phun trào dòng nước mát cứu sống dân sự giữa sa mạc khô cháy (Xuất 17:6; Dân số 20:11); Đức Giê-hô-va là Nguồn Nước Sống bị loài người chối bỏ (Giê-rê-mi 2:13); Tiên kiến về dòng sông từ Đền Thờ chảy ra làm ngọt cả Biển Chết (Ê-xê-chi-ên 47:1-12).",
            "passages": ["Xuất Ê-díp-tô ký 17:1-6", "Dân số ký 20:11", "Giê-rê-mi 2:13", "Ê-xê-chi-ên 47:1-12", "Ê-sai 55:1"]
        },
        "epoch_2_incarnation": {
            "name": "Thời Kỳ Giáng Trần",
            "phase_type": "Nhập Thể, Thập Tự & Ứng Nghiệm (First Coming & Fulfillment)",
            "description": "Chúa Giê-xu bên giếng Gia-cốp phán với người phụ nữ Sa-ma-ri: 'Nước Ta cho sẽ thành một mạch nước trong người ấy văng ra cho đến sự sống đời đời' (Giăng 4:14); Ngày cuối cùng Lễ Lều Tạm: 'Kẻ nào tin Ta, sông nước sống sẽ chảy từ trong lòng mình, chỉ về Đức Thánh Linh' (Giăng 7:37-39); Hòn đá theo dân sự chính là Đấng Christ (1 Cô-rinh-tô 10:4).",
            "passages": ["Giăng 4:10-14", "Giăng 7:37-39", "Giăng 19:34", "1 Cô-rinh-tô 10:4"]
        },
        "epoch_3_parousia": {
            "name": "Thời Kỳ Tái Lâm",
            "phase_type": "Vinh Hiển Đời Đời & Hoàn Tất (Second Coming & Consummation)",
            "description": "Sông nước sự sống trong suốt như pha lê tuôn trào từ Ngai của Đức Chúa Trời và Chiên Con nuôi dưỡng muôn dân muôn đời (Khải 22:1); Tiếng mời gọi cuối cùng của Kinh Thánh: 'Kẻ nào khát hãy đến, kẻ nào muốn hãy uống nước sự sống miễn phí' (Khải 22:17).",
            "passages": ["Khải huyền 7:17", "Khải huyền 21:6", "Khải huyền 22:1-2", "Khải huyền 22:17"]
        },
        "ot_shadow": "Hòn đá bị đập phun nước (Xuất 17); Đức Chúa Trời là Nguồn Nước Sống (Giê-rê-mi 2:13); Sông Đền Thờ (Ê-xê-chi-ên 47).",
        "nt_fulfillment": "Chúa Giê-xu ban Nước Hằng Sống bên giếng Sa-ma-ri (Giăng 4); Sông Nước Sống Thánh Linh (Giăng 7:38).",
        "key_passages": ["Xuất Ê-díp-tô ký 17:1-6", "Giăng 4:10-14", "Giăng 7:37-39", "1 Cô-rinh-tô 10:4", "Khải huyền 22:1-2"],
        "hermeneutical_notes": "Phao-lô khẳng định hòn đá sa mạc chính là Đấng Christ (1 Cô-rinh-tô 10:4). Ngài đã chịu đập vỡ trên Thập tự giá để dòng huyết và nước sự sống tuôn trào cho nhân loại."
    },
    {
        "id": "cornerstone",
        "title_vi": "Đá Góc Nhà & Hòn Đá Thử Nghiệm (The Chief Cornerstone)",
        "icon": "fa-cubes",
        "symbol_category": "Kiến trúc & Nền tảng Thuộc Linh",
        "search_keywords": ["đá góc nhà", "hòn đá vấp chân", "vầng đá", "nền tảng", "đá sống"],
        "theological_meaning": "Nền tảng căn bản, chuẩn mực định hướng toàn bộ tòa nhà đức tin của Hội Thánh Đức Chúa Trời.",
        "epoch_1_ot": {
            "name": "Thời Kỳ Cựu Ước",
            "phase_type": "Lời Hứa & Hình Bóng Tiên Tri (Shadows & Types)",
            "description": "Hòn đá thợ xây nhà loại bỏ đã trở nên hòn đá góc nhà (Thi thiên 118:22); Chúa đặt tại Si-ôn một hòn đá làm nền tảng vững bền, hòn đá thử nghiệm quý giá (Ê-sai 28:16); Hòn đá không bởi tay người đục ra đập tan pho tượng các đế quốc thế gian (Đa-ni-ên 2:34, 44-45).",
            "passages": ["Thi thiên 118:22-23", "Ê-sai 28:16", "Đa-ni-ên 2:34-35", "Đa-ni-ên 2:44-45"]
        },
        "epoch_2_incarnation": {
            "name": "Thời Kỳ Giáng Trần",
            "phase_type": "Nhập Thể, Thập Tự & Ứng Nghiệm (First Coming & Fulfillment)",
            "description": "Chúa Giê-xu tự nhận Ngài là Hòn Đá Góc Nhà bị các thầy thông giáo loại bỏ (Ma-thi-ơ 21:42); Hội Thánh được xây dựng trên nền các sứ đồ và tiên tri, chính Đức Chúa Jêsus Christ là Đá Góc Nhà (Ê-phê-sô 2:20); Với người tin Ngài là châu báu, với kẻ bất phục Ngài là hòn đá vấp chân (1 Phi-e-rơ 2:4-8).",
            "passages": ["Ma-thi-ơ 21:42-44", "Công vụ 4:11", "Ê-phê-sô 2:19-22", "1 Phi-e-rơ 2:4-8"]
        },
        "epoch_3_parousia": {
            "name": "Thời Kỳ Tái Lâm",
            "phase_type": "Vinh Hiển Đời Đời & Hoàn Tất (Second Coming & Consummation)",
            "description": "Hòn Đá Nước Trời đập vỡ toàn bộ các thể chế kiêu ngạo của con người để trở thành một ngọn núi lớn đầy dẫy khắp đất (Đa-ni-ên 2:35); 12 nền móng của Thành Thánh Giê-ru-sa-lem Mới mang tên 12 sứ đồ của Chiên Con, tỏa sáng rực rỡ ngọc báu vĩnh hằng (Khải 21:14-20).",
            "passages": ["Đa-ni-ên 2:35", "Đa-ni-ên 2:44", "Khải huyền 21:14-20"]
        },
        "ot_shadow": "Hòn đá thợ xây bỏ thành đá góc (Thi thiên 118:22); Đá nền tại Si-ôn (Ê-sai 28:16); Hòn đá đập tượng (Đa-ni-ên 2).",
        "nt_fulfillment": "Chúa Giê-xu là Đá Góc Nhà của Hội Thánh (Ma-thi-ơ 21:42; Ê-phê-sô 2:20; 1 Phi-e-rơ 2:6).",
        "key_passages": ["Thi thiên 118:22-23", "Ê-sai 28:16", "Ma-thi-ơ 21:42", "Ê-phê-sô 2:19-22", "1 Phi-e-rơ 2:4-8", "Khải huyền 21:14"],
        "hermeneutical_notes": "Đá góc nhà trong kiến trúc thời cổ quyết định cả góc phương vị và độ vững chắc của toàn bộ công trình; ai vấp trên đá ấy sẽ tan xương, đá ấy rơi trúng ai thì kẻ đó nát như bụi."
    },
    {
        "id": "bronze_serpent",
        "title_vi": "Con Rắn Đồng & Sự Nhìn Xem Để Được Cứu (The Bronze Serpent)",
        "icon": "fa-staff-snake",
        "symbol_category": "Vật Phẩm Tiên Tri & Sự Cứu Chuộc",
        "search_keywords": ["rắn đồng", "con rắn", "treo lên", "nhìn xem", "nọc độc"],
        "theological_meaning": "Hình ảnh tiên tri về Đấng vô tội mang lấy hình hài và bản án của kẻ có tội, bị treo lên cây gỗ để bất kỳ ai tin và nhìn xem Ngài đều được tha tội và sống.",
        "epoch_1_ot": {
            "name": "Thời Kỳ Cựu Ước",
            "phase_type": "Lời Hứa & Hình Bóng Tiên Tri (Shadows & Types)",
            "description": "Dân Y-sơ-ra-ên lằm bằm chống Chúa bị rắn lửa cắn chết vô số; Đức Chúa Trời bảo Môi-se đúc một con rắn bằng đồng treo lên cây sào: Hễ ai bị rắn cắn mà ngước nhìn con rắn đồng thì được sống (Dân số 21:4-9).",
            "passages": ["Dân số ký 21:4-9", "Sáng thế ký 3:15"]
        },
        "epoch_2_incarnation": {
            "name": "Thời Kỳ Giáng Trần",
            "phase_type": "Nhập Thể, Thập Tự & Ứng Nghiệm (First Coming & Fulfillment)",
            "description": "Chúa Giê-xu giải nghĩa trực tiếp cho Ni-cô-đem: 'Xưa Môi-se treo con rắn lên nơi đồng vắng thể nào, thì Con Người cũng phải bị treo lên dường ấy, hầu cho hễ ai tin đến Ngài đều được sự sống đời đời' (Giăng 3:14-15); Đấng Christ mang lấy hình thể xác thịt tội lỗi để xử đoán tội lỗi (Rô-ma 8:3; 2 Cô-rinh-tô 5:21).",
            "passages": ["Giăng 3:14-16", "Giăng 8:28", "Giăng 12:32-33", "2 Cô-rinh-tô 5:21"]
        },
        "epoch_3_parousia": {
            "name": "Thời Kỳ Tái Lâm",
            "phase_type": "Vinh Hiển Đời Đời & Hoàn Tất (Second Coming & Consummation)",
            "description": "Con rắn xưa tức ma quỷ và Sa-tan - kẻ đã gieo nọc độc tội lỗi từ vườn Ê-đen - bị Đấng Christ quẳng xuống vực sâu và quăng vào hồ lửa đời đời; nọc độc sự chết bị nuốt mất hoàn toàn trong sự chiến thắng vinh hiển (Khải 20:1-3, 10; 1 Cô-rinh-tô 15:54-57).",
            "passages": ["Khải huyền 20:1-3", "Khải huyền 20:10", "1 Cô-rinh-tô 15:54-57"]
        },
        "ot_shadow": "Môi-se treo con rắn đồng trên cây sào nơi đồng vắng (Dân số 21:4-9).",
        "nt_fulfillment": "Chúa Giê-xu bị treo trên Thập tự giá để ai tin Ngài được sống đời đời (Giăng 3:14-15).",
        "key_passages": ["Dân số ký 21:4-9", "Giăng 3:14-16", "2 Cô-rinh-tô 5:21", "Khải huyền 20:1-3", "Khải huyền 20:10"],
        "hermeneutical_notes": "Rắn đồng không có nọc độc nhưng mang hình hài con rắn; Đấng Christ hoàn toàn vô tội nhưng mang lấy bản án tội lỗi của cả nhân loại trên cây gỗ."
    },
    {
        "id": "tree_of_life",
        "title_vi": "Cây Sự Sống Từ Sáng Thế Đến Khải Huyền (The Tree of Life)",
        "icon": "fa-tree",
        "symbol_category": "Thực vật & Cõi Đời Đời",
        "search_keywords": ["cây sự sống", "ê-đen", "trái sự sống", "vườn địa đàng", "lá cây chữa lành"],
        "theological_meaning": "Biểu tượng cho sự sống thần thượng bất diệt bắt nguồn từ Đức Chúa Trời, bị đánh mất do sa ngã nhưng được khôi phục trọn vẹn qua Đấng Christ.",
        "epoch_1_ot": {
            "name": "Thời Kỳ Cựu Ước",
            "phase_type": "Lời Hứa & Hình Bóng Tiên Tri (Shadows & Types)",
            "description": "Cây Sự Sống được đặt giữa vườn Ê-đen (Sáng 2:9); Sau khi loài người sa ngã phạm tội, đường đến Cây Sự Sống bị chặn lại bởi các Chê-ru-bim và thanh gươm lửa sáng lòa vì con người không thể sống đời đời trong tình trạng tội lỗi (Sáng 3:22-24; Châm ngôn 3:18).",
            "passages": ["Sáng thế ký 2:9", "Sáng thế ký 3:22-24", "Châm ngôn 3:18", "Châm ngôn 11:30"]
        },
        "epoch_2_incarnation": {
            "name": "Thời Kỳ Giáng Trần",
            "phase_type": "Nhập Thể, Thập Tự & Ứng Nghiệm (First Coming & Fulfillment)",
            "description": "Cây gỗ Thập Tự Giá - nơi Chúa Giê-xu gánh thay rủa sả cho nhân loại - đã trở thành Cây Sự Sống cứu chuộc: 'Ngài gánh tội lỗi chúng ta trong thân thể Ngài trên cây gỗ, hầu cho chúng ta chết về tội lỗi và sống cho sự công bình' (1 Phi-e-rơ 2:24; Ga-la-ti 3:13).",
            "passages": ["1 Phi-e-rơ 2:24", "Ga-la-ti 3:13", "Công vụ 5:30", "Công vụ 10:39"]
        },
        "epoch_3_parousia": {
            "name": "Thời Kỳ Tái Lâm",
            "phase_type": "Vinh Hiển Đời Đời & Hoàn Tất (Second Coming & Consummation)",
            "description": "Cây Sự Sống trổ hoa kết quả giữa Thành Thánh Giê-ru-sa-lem Mới, mỗi tháng sinh một mùa trái và lá cây dùng để chữa lành các dân; phước cho kẻ giặt áo mình để có quyền đến Cây Sự Sống và bước qua các cửa vào Thành (Khải 2:7; 22:2, 14).",
            "passages": ["Khải huyền 2:7", "Khải huyền 22:2", "Khải huyền 22:14"]
        },
        "ot_shadow": "Cây Sự Sống nơi vườn Ê-đen bị canh giữ bởi gươm lửa (Sáng thế ký 2:9; 3:24).",
        "nt_fulfillment": "Cây Thập Tự Giá Chúa gánh tội thay (1 Phi-e-rơ 2:24; Ga-la-ti 3:13).",
        "key_passages": ["Sáng thế ký 2:9", "Sáng thế ký 3:22-24", "1 Phi-e-rơ 2:24", "Khải huyền 2:7", "Khải huyền 22:2", "Khải huyền 22:14"],
        "hermeneutical_notes": "Hành trình cứu rỗi mở đầu với Cây Sự Sống bị đánh mất trong Sáng thế ký, đi qua Cây Gỗ Thập Tự trong các sách Tin Lành, và khép lại với Cây Sự Sống được mở ra cho muôn dân trong Khải Huyền."
    },
    {
        "id": "tabernacle_temple",
        "title_vi": "Đền Tạm & Đền Thờ Nơi Ngự Của Đức Chúa Trời (Tabernacle & Temple)",
        "icon": "fa-campground",
        "symbol_category": "Kiến trúc Thánh & Sự Hiện Diện Của Chúa",
        "search_keywords": ["đền tạm", "đền thờ", "nơi thánh", "nơi chí thánh", "màn đền thờ", "hòm giao ước"],
        "theological_meaning": "Nơi Đức Chúa Trời thánh khiết ngự giữa dân sự của Ngài, tiên báo về sự nhập thể của Ngài và Hội Thánh là Đền Thờ của Đức Thánh Linh.",
        "epoch_1_ot": {
            "name": "Thời Kỳ Cựu Ước",
            "phase_type": "Lời Hứa & Hình Bóng Tiên Tri (Shadows & Types)",
            "description": "Đền Tạm đồng vắng theo kiểu mẫu trên núi chỉ cho Môi-se (Xuất 25:8-9); Đền Thờ Sa-lô-môn nguy nga tại Giê-ru-sa-lem nơi mây vinh quang Shekinah giáng ngự đầy dẫy (1 Các Vua 8:10-11); Bức màn ngăn cách Nơi Thánh và Nơi Chí Thánh chỉ thầy tế lễ thượng phẩm mới được vào mỗi năm một lần kèm huyết chuộc tội (Lê-vi 16).",
            "passages": ["Xuất Ê-díp-tô ký 25:8-9", "Xuất Ê-díp-tô ký 40:34-35", "1 Các Vua 8:10-11", "Lê-vi ký 16:1-34"]
        },
        "epoch_2_incarnation": {
            "name": "Thời Kỳ Giáng Trần",
            "phase_type": "Nhập Thể, Thập Tự & Ứng Nghiệm (First Coming & Fulfillment)",
            "description": "Ngôi Lời đã trở nên xác thịt, đóng trại (tabernacled) giữa chúng ta đầy ơn và chân lý (Giăng 1:14); Chúa Giê-xu phán: 'Hãy phá đền thờ này đi, trong ba ngày Ta sẽ dựng lại', chỉ về thân thể Ngài (Giăng 2:19-21); Khi Ngài trút hơi thở trên Thập tự giá, bức màn trong đền thờ xé đôi từ trên xuống dưới mở toang con đường vào Nơi Chí Thánh (Ma-thi-ơ 27:51; Hê-bơ-rơ 10:19-22); Thân thể tín đồ là Đền Thờ của Đức Thánh Linh (1 Cô-rinh-tô 6:19).",
            "passages": ["Giăng 1:14", "Giăng 2:19-21", "Ma-thi-ơ 27:51", "1 Cô-rinh-tô 6:19", "Hê-bơ-rơ 9:11-12", "Hê-bơ-rơ 10:19-22"]
        },
        "epoch_3_parousia": {
            "name": "Thời Kỳ Tái Lâm",
            "phase_type": "Vinh Hiển Đời Đời & Hoàn Tất (Second Coming & Consummation)",
            "description": "Đền Tạm của Đức Chúa Trời ở cùng loài người: Ngài sẽ ở với họ và lau ráo nước mắt (Khải 21:3); Thành Thánh Giê-ru-sa-lem Mới không có đền thờ bằng gạch đá nào nữa, vì Đức Chúa Trời Toàn Năng và Chiên Con chính là Đền Thờ của thành (Khải 21:22).",
            "passages": ["Khải huyền 11:19", "Khải huyền 15:5", "Khải huyền 21:3", "Khải huyền 21:22"]
        },
        "ot_shadow": "Đền Tạm Môi-se (Xuất 25); Đền Thờ Sa-lô-môn (1 Các Vua 8); Bức màn Nơi Chí Thánh (Lê-vi 16).",
        "nt_fulfillment": "Ngôi Lời đóng trại (Giăng 1:14); Màn đền thờ xé đôi (Ma-thi-ơ 27:51); Thân thể tín đồ là đền thờ (1 Cô-rinh-tô 6:19).",
        "key_passages": ["Xuất Ê-díp-tô ký 25:8-9", "Giăng 1:14", "Giăng 2:19-21", "Hê-bơ-rơ 9:11-12", "Khải huyền 21:3", "Khải huyền 21:22"],
        "hermeneutical_notes": "Mọi vật dụng trong Đền Tạm (Bàn thờ của lễ thiêu, Thùng đồng, Bàn bánh trần thiết, Chân đèn vàng, Bàn thờ xông hương, Hòm Giao Ước) đều là bóng hình trọn vẹn chỉ về Đấng Christ và công trình cứu chuộc của Ngài."
    },
    {
        "id": "good_shepherd",
        "title_vi": "Người Chăn Hiền Lành & Đấng Chăn Chiên Lớn (The Good Shepherd)",
        "icon": "fa-person-walking-arrow-right",
        "symbol_category": "Chức Vụ & Sự Chăm Sóc Thuộc Linh",
        "search_keywords": ["người chăn", "chăn chiên", "rằn chiên", "bầy chiên", "đấng chăn chiên"],
        "theological_meaning": "Tình yêu thương chăm sóc tận tụy, bảo vệ bầy chiên của Đức Chúa Trời và sẵn sàng hy sinh mạng sống vì đàn chiên.",
        "epoch_1_ot": {
            "name": "Thời Kỳ Cựu Ước",
            "phase_type": "Lời Hứa & Hình Bóng Tiên Tri (Shadows & Types)",
            "description": "Đức Giê-hô-va là Đấng Chăn Giữ tôi, tôi sẽ chẳng thiếu thốn gì (Thi thiên 23); Đức Chúa Trời quở trách những kẻ chăn thuê tham lam làm tản lạc bầy chiên và hứa chính Ngài sẽ thân hành tìm kiếm, chăn dắt bầy chiên Ngài qua một Đấng Chăn thuộc dòng Đa-vít (Ê-xê-chi-ên 34:11-23; Ê-sai 40:11).",
            "passages": ["Thi thiên 23:1-6", "Ê-sai 40:11", "Ê-xê-chi-ên 34:11-23", "Xa-cha-ri 13:7"]
        },
        "epoch_2_incarnation": {
            "name": "Thời Kỳ Giáng Trần",
            "phase_type": "Nhập Thể, Thập Tự & Ứng Nghiệm (First Coming & Fulfillment)",
            "description": "Chúa Giê-xu tuyên xưng: 'Ta là Người Chăn Hiền Lành; Người Chăn Hiền Lành vì chiên mình phó sự sống' (Giăng 10:11-15); Ngài chạnh lòng thương đám đông khốn cùng như chiên không người chăn (Ma-thi-ơ 9:36); Ngài là Đấng Chăn Chiên Lớn sống lại từ cõi chết bởi huyết giao ước đời đời (Hê-bơ-rơ 13:20).",
            "passages": ["Giăng 10:1-18", "Ma-thi-ơ 9:36", "Hê-bơ-rơ 13:20", "1 Phi-e-rơ 2:25"]
        },
        "epoch_3_parousia": {
            "name": "Thời Kỳ Tái Lâm",
            "phase_type": "Vinh Hiển Đời Đời & Hoàn Tất (Second Coming & Consummation)",
            "description": "Khi Đấng Làm Đầu Bầy Chiên hiện ra, những kẻ chăn trung tín sẽ nhận mão triều thiên vinh hiển không hề tàn héo (1 Phi-e-rơ 5:4); Chúa phân rẽ muôn dân như người chăn phân rẽ chiên với dê (Ma-thi-ơ 25:31-33); Chiên Con ngự giữa ngai sẽ chăn dắt và dẫn họ đến các suối nước sống đời đời (Khải 7:17).",
            "passages": ["Ma-thi-ơ 25:31-33", "1 Phi-e-rơ 5:4", "Khải huyền 7:17"]
        },
        "ot_shadow": "Chúa là Đấng Chăn Giữ (Thi thiên 23); Chúa hứa sai Đấng Chăn Đa-vít (Ê-xê-chi-ên 34).",
        "nt_fulfillment": "Chúa Giê-xu là Người Chăn Hiền Lành phó mạng vì chiên (Giăng 10:11); Đấng Chăn Chiên Lớn (Hê-bơ-rơ 13:20).",
        "key_passages": ["Thi thiên 23:1-6", "Ê-xê-chi-ên 34:11-23", "Giăng 10:11-18", "1 Phi-e-rơ 5:4", "Khải huyền 7:17"],
        "hermeneutical_notes": "Sự mầu nhiệm tột bậc của thần học Tân Ước: Đấng Chăn Chiên Hiền Lành (Giăng 10) đồng thời cũng chính là Chiên Con hiến tế (Giăng 1:29) và là Chiên Con chăn bầy trên Ngai (Khải 7:17)."
    },
    {
        "id": "high_priest",
        "title_vi": "Thầy Tế Lễ Thượng Phẩm Dòng Mên-chi-xê-đéc (The Great High Priest)",
        "icon": "fa-hands-praying",
        "symbol_category": "Chức Vụ Thánh & Cầu Thay",
        "search_keywords": ["thầy tế lễ", "thượng phẩm", "mên-chi-xê-đéc", "a-rôn", "cầu thay"],
        "theological_meaning": "Đấng Trung Bảo duy nhất giữa Đức Chúa Trời và loài người, dâng của lễ chuộc tội một lần đủ cả và hằng sống để cầu thay cho chúng ta.",
        "epoch_1_ot": {
            "name": "Thời Kỳ Cựu Ước",
            "phase_type": "Lời Hứa & Hình Bóng Tiên Tri (Shadows & Types)",
            "description": "Vua Sa-lem Mên-chi-xê-đéc chúc phước cho Áp-ra-ham (Sáng 14:18-20); Chức tế lễ dòng A-rôn dâng sinh tế mỗi ngày và vào Nơi Chí Thánh Ngày Chuộc Tội (Xuất 28-29; Lê-vi 16); Lời tiên tri Đấng Mê-si-a là Thầy Tế Lễ đời đời theo dòng Mên-chi-xê-đéc (Thi thiên 110:4).",
            "passages": ["Sáng thế ký 14:18-20", "Xuất Ê-díp-tô ký 28:1-4", "Lê-vi ký 16:1-34", "Thi thiên 110:4"]
        },
        "epoch_2_incarnation": {
            "name": "Thời Kỳ Giáng Trần",
            "phase_type": "Nhập Thể, Thập Tự & Ứng Nghiệm (First Coming & Fulfillment)",
            "description": "Chúa Giê-xu là Thầy Tế Lễ Thượng Phẩm lớn đã trải qua các từng trời; Ngài không dùng huyết dê đực và bò con nhưng lấy chính huyết mình bước vào Nơi Rất Thánh một lần đủ cả (Hê-bơ-rơ 4:14-16; 7:23-28; 9:11-14); Ngài hằng sống để cầu thay cho kẻ cậy Ngài đến cùng Đức Chúa Trời (Hê-bơ-rơ 7:25).",
            "passages": ["Hê-bơ-rơ 4:14-16", "Hê-bơ-rơ 7:23-28", "Hê-bơ-rơ 8:1-6", "Hê-bơ-rơ 9:11-14"]
        },
        "epoch_3_parousia": {
            "name": "Thời Kỳ Tái Lâm",
            "phase_type": "Vinh Hiển Đời Đời & Hoàn Tất (Second Coming & Consummation)",
            "description": "Đấng Christ mặc áo dài chấm chân thắt đai vàng ngang ngực đứng giữa 7 chân đèn vàng quan sát và phán xét Hội Thánh (Khải 1:13); Ngài hoàn tất chức vụ cầu thay để tiếp rước toàn thể dân tộc thánh làm chức thầy tế lễ cho Đức Chúa Trời trị vì đời đời (Khải 1:6; 5:10; 20:6).",
            "passages": ["Khải huyền 1:12-16", "Khải huyền 5:9-10", "Khải huyền 20:6"]
        },
        "ot_shadow": "Mên-chi-xê-đéc (Sáng 14); Chức tế lễ A-rôn (Xuất 28); Tiên tri về Thầy tế lễ đời đời (Thi thiên 110:4).",
        "nt_fulfillment": "Chúa Giê-xu là Thầy Tế Lễ Thượng Phẩm vào Nơi Rất Thánh bằng chính huyết mình (Hê-bơ-rơ 4:14; 9:12).",
        "key_passages": ["Thi thiên 110:4", "Hê-bơ-rơ 4:14-16", "Hê-bơ-rơ 7:23-28", "Hê-bơ-rơ 9:11-14", "Khải huyền 1:13", "Khải huyền 5:10"],
        "hermeneutical_notes": "Chức tế lễ dòng Lê-vi bị giới hạn bởi sự chết và phải dâng lễ cho tội mình trước; Đấng Christ vô tội, bất diệt theo dòng Mên-chi-xê-đéc, dâng chính Ngài làm của tế lễ tuyệt đối trọn hảo."
    },
    {
        "id": "lion_of_judah",
        "title_vi": "Sư Tử Của Chi Phái Giu-đa (The Lion of Judah)",
        "icon": "fa-shield-cat",
        "symbol_category": "Vương Quyền & Đấng Chiến Thắng",
        "search_keywords": ["sư tử", "giu-đa", "vương trượng", "chiến thắng", "sức mạnh"],
        "theological_meaning": "Quyền năng tối thượng, uy nghi vương quyền và sự đắc thắng dứt khoát của Đấng Mê-si-a trên mọi quyền lực tối tăm.",
        "epoch_1_ot": {
            "name": "Thời Kỳ Cựu Ước",
            "phase_type": "Lời Hứa & Hình Bóng Tiên Tri (Shadows & Types)",
            "description": "Gia-cốp trối trăn chúc phước: 'Giu-đa là sư tử con... Vương trượng chẳng hề dời khỏi Giu-đa, gậy chỉ huy chẳng rời chân nó cho đến chừng Đấng Si-lô đến' (Sáng 49:9-10); Dòng dõi Đa-vít thuộc chi phái Giu-đa được hứa ban ngôi nước đời đời (2 Sa-mu-ên 7:12-16).",
            "passages": ["Sáng thế ký 49:8-10", "Dân số ký 24:9", "2 Sa-mu-ên 7:12-16"]
        },
        "epoch_2_incarnation": {
            "name": "Thời Kỳ Giáng Trần",
            "phase_type": "Nhập Thể, Thập Tự & Ứng Nghiệm (First Coming & Fulfillment)",
            "description": "Chúa Giê-xu giáng sinh thuộc dòng dõi Giu-đa và Đa-vít theo phần xác (Ma-thi-ơ 1:1-3; Rô-ma 1:3; Hê-bơ-rơ 7:14); Ngài chiến thắng ma quỷ và thế gian không phải bằng gươm đao xác thịt mà bằng sự vâng phục trọn vẹn và sự phục sinh đắc thắng từ cõi chết (Cô-lô-se 2:15; Giăng 16:33).",
            "passages": ["Ma-thi-ơ 1:1-3", "Lu-ca 1:32-33", "Cô-lô-se 2:15", "Hê-bơ-rơ 7:14"]
        },
        "epoch_3_parousia": {
            "name": "Thời Kỳ Tái Lâm",
            "phase_type": "Vinh Hiển Đời Đời & Hoàn Tất (Second Coming & Consummation)",
            "description": "Một trưởng lão tuyên bố trong Khải Huyền: 'Chớ khóc, kìa Sư Tử của chi phái Giu-đa, Chồi của Đa-vít, đã thắng, nên có quyền mở quyển sách và bảy ấn' (Khải 5:5); Ngài cỡi ngựa trắng tái lâm với danh hiệu VUA CỦA CÁC VUA VÀ CHÚA CỦA CÁC CHÚA để phán xét thế gian (Khải 19:11-16).",
            "passages": ["Khải huyền 5:5", "Khải huyền 19:11-16", "Khải huyền 22:16"]
        },
        "ot_shadow": "Giu-đa là sư tử con, vương trượng không rời khỏi Giu-đa (Sáng 49:9-10).",
        "nt_fulfillment": "Chúa Giê-xu thuộc dòng Giu-đa (Hê-bơ-rơ 7:14); Đắc thắng các quyền lực tối tăm (Cô-lô-se 2:15).",
        "key_passages": ["Sáng thế ký 49:9-10", "Cô-lô-se 2:15", "Khải huyền 5:5", "Khải huyền 19:11-16"],
        "hermeneutical_notes": "Sự kết hợp nghịch lý tuyệt mỹ: Khi Giăng nghe giới thiệu về Sư Tử chi phái Giu-đa (Khải 5:5), ông quay lại thì thấy một Chiên Con như đã bị giết (Khải 5:6). Chúa Giê-xu chiến thắng như Sư Tử qua bản tính Chiên Con hiến tế."
    },
    {
        "id": "bride_and_groom",
        "title_vi": "Chàng Rể & Nàng Dâu Tinh Sạch (The Bridegroom & The Bride)",
        "icon": "fa-ring",
        "symbol_category": "Giao Ước & Tình Yêu Thuộc Linh",
        "search_keywords": ["chàng rể", "nàng dâu", "tiệc cưới", "hôn nhân", "vợ chiên con"],
        "theological_meaning": "Mối quan hệ giao ước tình yêu sâu sắc, mật thiết và vĩnh cửu giữa Đức Chúa Trời / Đấng Christ với dân sự cứu chuộc của Ngài.",
        "epoch_1_ot": {
            "name": "Thời Kỳ Cựu Ước",
            "phase_type": "Lời Hứa & Hình Bóng Tiên Tri (Shadows & Types)",
            "description": "Đức Giê-hô-va là Người Chồng giao ước của Y-sơ-ra-ên tại núi Si-na-i (Ê-sai 54:5; Giê-rê-mi 31:32); Bi kịch ngoại tình thuộc linh khi Y-sơ-ra-ên thờ thần tượng và tình yêu phục hồi kiên định qua chuyện tiên tri Ô-sê (Ô-sê 2-3); Khúc ca diễm tình Nhã Ca mô tả tình yêu tuyệt đối giữa Chàng và Nàng (Nhã Ca 2:16).",
            "passages": ["Ê-sai 54:5", "Giê-rê-mi 2:2", "Giê-rê-mi 31:32", "Ô-sê 2:19-20", "Nhã Ca 2:16"]
        },
        "epoch_2_incarnation": {
            "name": "Thời Kỳ Giáng Trần",
            "phase_type": "Nhập Thể, Thập Tự & Ứng Nghiệm (First Coming & Fulfillment)",
            "description": "Chúa Giê-xu tự nhận là Chàng Rể: môn đồ không thể kiêng ăn khi Chàng Rể còn ở cùng (Ma-thi-ơ 9:15); Phao-lô ví hôn nhân là hình ảnh huyền nhiệm chỉ về Đấng Christ và Hội Thánh: Ngài yêu Hội Thánh và phó chính mình vì Hội Thánh để làm cho Hội Thánh tinh sạch không tì vết (Ê-phê-sô 5:25-32; 2 Cô-rinh-tô 11:2).",
            "passages": ["Ma-thi-ơ 9:15", "Giăng 3:29", "2 Cô-rinh-tô 11:2", "Ê-phê-sô 5:25-32"]
        },
        "epoch_3_parousia": {
            "name": "Thời Kỳ Tái Lâm",
            "phase_type": "Vinh Hiển Đời Đời & Hoàn Tất (Second Coming & Consummation)",
            "description": "Tiệc Cưới Chiên Con: Nàng Dâu đã chuẩn bị sẵn sàng, được mặc áo vải gai mịn sáng láng tinh sạch là các việc công bình của các thánh đồ (Khải 19:7-9); Thành Thánh Giê-ru-sa-lem Mới từ trời xuống như cô dâu trang điểm chờ chàng rể; Thánh Linh và Cô Dâu cùng nói: 'Hãy đến!' (Khải 21:2, 9; 22:17).",
            "passages": ["Khải huyền 19:7-9", "Khải huyền 21:2", "Khải huyền 21:9-10", "Khải huyền 22:17"]
        },
        "ot_shadow": "Chúa là Chồng của Y-sơ-ra-ên (Ê-sai 54:5); Giao ước tình yêu Ô-sê; Khúc ca Nhã Ca.",
        "nt_fulfillment": "Chúa Giê-xu là Chàng Rể (Ma-thi-ơ 9:15); Đấng Christ yêu và thanh tẩy Hội Thánh (Ê-phê-sô 5:25-32).",
        "key_passages": ["Ê-sai 54:5", "Ê-phê-sô 5:25-32", "Khải huyền 19:7-9", "Khải huyền 21:2", "Khải huyền 22:17"],
        "hermeneutical_notes": "Toàn bộ lịch sử cứu rỗi vận hành từ hôn nhân đầu tiên ở vườn Ê-đen (A-đam và Ê-va) cho đến Hôn Lễ Chiên Con vĩnh cửu trong Khải Huyền; Đấng Christ dùng chính huyết mình để mua chuộc Nàng Dâu."
    },
    {
        "id": "ark_of_covenant",
        "title_vi": "Hòm Giao Ước & Nắp Thi Ân (The Ark of the Covenant & Mercy Seat)",
        "icon": "fa-box-archive",
        "symbol_category": "Vật Phẩm Thánh & Sự Hiện Diện Của Chúa",
        "search_keywords": ["hòm giao ước", "nắp thi ân", "chê-ru-bim", "bảng chứng cớ", "hòm bia"],
        "theological_meaning": "Tâm điểm ngự trị của Đức Chúa Trời, nơi công lý thánh khiết (luật pháp) gặp gỡ ân điển tha tội tuyệt đối (huyết trên Nắp Thi Ân).",
        "epoch_1_ot": {
            "name": "Thời Kỳ Cựu Ước",
            "phase_type": "Lời Hứa & Hình Bóng Tiên Tri (Shadows & Types)",
            "description": "Hòm Giao Ước bằng gỗ xi-tim bọc vàng ròng, chứa 2 bảng đá Mười Điều Răn, bình ma-na vàng và cây gậy trổ hoa của A-rôn (Xuất 25:10-22; Hê-bơ-rơ 9:4); Trên nắp hòm là Nắp Thi Ân với hai Chê-ru-bim chầu, nơi Chúa phán với Môi-se và nơi rảy huyết Ngày Chuộc Tội (Lê-vi 16:14-15).",
            "passages": ["Xuất Ê-díp-tô ký 25:10-22", "Lê-vi ký 16:14-15", "Dân số ký 10:35-36", "1 Sa-mu-ên 4-6", "1 Các Vua 8:6-9"]
        },
        "epoch_2_incarnation": {
            "name": "Thời Kỳ Giáng Trần",
            "phase_type": "Nhập Thể, Thập Tự & Ứng Nghiệm (First Coming & Fulfillment)",
            "description": "Đức Chúa Trời đã lập Đức Chúa Jêsus Christ làm của lễ chuộc tội (Hilasterion - Nắp Thi Ân) bởi đức tin trong huyết Ngài (Rô-ma 3:25); Đấng Christ không bước vào nơi thánh do tay người làm mà vào chính trên trời lấy huyết mình làm xong sự cứu chuộc đời đời (Hê-bơ-rơ 9:11-12, 24).",
            "passages": ["Rô-ma 3:24-25", "Hê-bơ-rơ 9:4-12", "Hê-bơ-rơ 9:23-28", "1 Giăng 2:2"]
        },
        "epoch_3_parousia": {
            "name": "Thời Kỳ Tái Lâm",
            "phase_type": "Vinh Hiển Đời Đời & Hoàn Tất (Second Coming & Consummation)",
            "description": "Đền Thờ của Đức Chúa Trời ở trên trời mở ra và Hòm Giao Ước của Ngài được thấy trong Đền Thờ; có những chớp nhoáng, tiếng ầm ầm, sấm sét, động đất và mưa đá lớn bày tỏ sự phán xét tối thượng và lòng thành tín đời đời (Khải 11:19).",
            "passages": ["Khải huyền 11:19", "Khải huyền 15:5"]
        },
        "ot_shadow": "Hòm Giao Ước trong Nơi Chí Thánh; Nắp Thi Ân rảy huyết ngày Chuộc Tội (Xuất 25; Lê-vi 16).",
        "nt_fulfillment": "Đấng Christ chính là Nắp Thi Ân (Hilasterion) bôi bằng huyết Ngài (Rô-ma 3:25; Hê-bơ-rơ 9:11-12).",
        "key_passages": ["Xuất Ê-díp-tô ký 25:10-22", "Lê-vi ký 16:14-15", "Rô-ma 3:25", "Hê-bơ-rơ 9:4-12", "Khải huyền 11:19"],
        "hermeneutical_notes": "Chữ Hilasterion trong Rô-ma 3:25 dùng đúng từ ngữ chỉ Nắp Thi Ân trong bản Bảy Mươi (LXX). Huyết Chiên Con phủ trên luật pháp kết tội bên trong hòm, biến ngôi phán xét thành Ngôi Ơn Phước (Hê-bơ-rơ 4:16)."
    },
    {
        "id": "salt_and_light",
        "title_vi": "Muối Của Đất & Ánh Sáng Thế Gian (Salt & Light)",
        "icon": "fa-sun",
        "symbol_category": "Yếu tố Tự nhiên & Đời sống Cơ Đốc",
        "search_keywords": ["muối của đất", "ánh sáng thế gian", "sự sáng", "ngọn đèn", "soi sáng"],
        "theological_meaning": "Bản sắc và sứ mạng của người cơ đốc: Muối có chức năng bảo tồn, chống hư hoại; Ánh sáng xua tan bóng tối và soi tỏ chân lý cứu rỗi.",
        "epoch_1_ot": {
            "name": "Thời Kỳ Cựu Ước",
            "phase_type": "Lời Hứa & Hình Bóng Tiên Tri (Shadows & Types)",
            "description": "Giao ước muối đời đời không hề biến cải trước mặt Đức Chúa Trời (Dân số 18:19; 2 Sử ký 13:5); Mọi của lễ chay phải nêm muối (Lê-vi 2:13); Lời Chúa là ngọn đèn soi chân và ánh sáng cho đường lối (Thi thiên 119:105); Lời tiên tri Y-sơ-ra-ên sẽ trở nên sự sáng cho muôn dân (Ê-sai 42:6; 60:1-3).",
            "passages": ["Lê-vi ký 2:13", "Dân số ký 18:19", "Thi thiên 119:105", "Ê-sai 42:6", "Ê-sai 60:1-3"]
        },
        "epoch_2_incarnation": {
            "name": "Thời Kỳ Giáng Trần",
            "phase_type": "Nhập Thể, Thập Tự & Ứng Nghiệm (First Coming & Fulfillment)",
            "description": "Chúa Giê-xu tuyên bố: 'Ta là Sự Sáng của thế gian; người nào theo Ta chẳng đi trong nơi tối tăm nhưng có sự sáng của sự sống' (Giăng 8:12); Ngài trao quyền cho môn đồ: 'Các ngươi là muối của đất... Các ngươi là sự sáng của thế gian... Hãy soi sáng trước mặt người ta' (Ma-thi-ơ 5:13-16; Phi-líp 2:15).",
            "passages": ["Ma-thi-ơ 5:13-16", "Giăng 1:4-9", "Giăng 8:12", "Phi-líp 2:15"]
        },
        "epoch_3_parousia": {
            "name": "Thời Kỳ Tái Lâm",
            "phase_type": "Vinh Hiển Đời Đời & Hoàn Tất (Second Coming & Consummation)",
            "description": "Trong Giê-ru-sa-lem Mới không cần mặt trời hay mặt trăng chiếu sáng, vì vinh hiển Đức Chúa Trời chói lọi soi sáng và Chiên Con là ngọn đèn của thành; các dân tộc sẽ bước đi trong sự sáng ấy (Khải 21:23-24; 22:5).",
            "passages": ["Khải huyền 21:23-24", "Khải huyền 22:5"]
        },
        "ot_shadow": "Giao ước muối (Lê-vi 2:13; Dân số 18:19); Ánh sáng cho muôn dân (Ê-sai 42:6; 60:1-3).",
        "nt_fulfillment": "Chúa Giê-xu là Sự Sáng thế gian (Giăng 8:12); Tín đồ là muối và ánh sáng (Ma-thi-ơ 5:13-16).",
        "key_passages": ["Lê-vi ký 2:13", "Ê-sai 60:1-3", "Ma-thi-ơ 5:13-16", "Giăng 8:12", "Khải huyền 21:23-24"],
        "hermeneutical_notes": "Muối thời cổ lấy từ Biển Chết nếu lẫn đất đá sẽ mất mặn; người theo Chúa nếu thỏa hiệp với trần gian sẽ mất phẩm chất thánh khiết và không còn tác dụng bảo quản xã hội."
    },
    {
        "id": "fire",
        "title_vi": "Lửa Thánh & Lửa Luyện Lọc (Holy Fire)",
        "icon": "fa-fire",
        "symbol_category": "Hiện tượng Thiên nhiên & Sự Thánh Khiết",
        "search_keywords": ["lửa thánh", "lửa thiêu đốt", "bụi gai cháy", "lửa luyện lọc", "hồ lửa"],
        "theological_meaning": "Sự hiện diện thánh khiết đáng kinh sợ của Đức Chúa Trời, sự thanh tẩy thiêu đốt điều ô uế và ngọn lửa phán xét công bình.",
        "epoch_1_ot": {
            "name": "Thời Kỳ Cựu Ước",
            "phase_type": "Lời Hứa & Hình Bóng Tiên Tri (Shadows & Types)",
            "description": "Bụi gai cháy không tàn gọi Môi-se (Xuất 3:2); Trụ lửa dẫn đường ban đêm (Xuất 13:21); Lửa từ trời giáng xuống bàn thờ thiêu nuốt của lễ Ê-li trên núi Cạt-mên (1 Các Vua 18:38); Than hồng chạm môi Ê-sai tẩy sạch tội ác (Ê-sai 6:6-7); Lời tiên tri về Đấng đến như lửa thợ luyện bạc (Ma-la-chi 3:2-3).",
            "passages": ["Xuất Ê-díp-tô ký 3:2-5", "Xuất Ê-díp-tô ký 13:21", "1 Các Vua 18:38", "Ê-sai 6:6-7", "Ma-la-chi 3:2-3"]
        },
        "epoch_2_incarnation": {
            "name": "Thời Kỳ Giáng Trần",
            "phase_type": "Nhập Thể, Thập Tự & Ứng Nghiệm (First Coming & Fulfillment)",
            "description": "Giăng Báp-tít làm chứng: 'Đấng đến sau ta sẽ làm phép báp-tem cho các ngươi bằng Đức Thánh Linh và bằng lửa' (Ma-thi-ơ 3:11); Đức Thánh Linh giáng lâm ngày Lễ Ngũ Tuần với hình lưỡi như bằng lửa đậu trên mỗi môn đồ (Công vụ 2:3-4); Đức Chúa Trời chúng ta là đám lửa thiêu đốt (Hê-bơ-rơ 12:29).",
            "passages": ["Ma-thi-ơ 3:11-12", "Công vụ 2:1-4", "1 Cô-rinh-tô 3:12-15", "Hê-bơ-rơ 12:29"]
        },
        "epoch_3_parousia": {
            "name": "Thời Kỳ Tái Lâm",
            "phase_type": "Vinh Hiển Đời Đời & Hoatl Tất (Second Coming & Consummation)",
            "description": "Chúa Giê-xu sẽ hiện ra trong ngọn lửa hừng phán xét những kẻ chẳng nhận biết Đức Chúa Trời (2 Tê-sa-lô-ni-ca 1:7-8); Trời đất hiện tại được gìn giữ cho lửa của ngày phán xét (2 Phi-e-rơ 3:7, 10-12); Sa-tan, con thú, tiên tri giả và sự chết bị quăng vào hồ lửa đời đời (Khải 20:10, 14-15).",
            "passages": ["2 Tê-sa-lô-ni-ca 1:7-8", "2 Phi-e-rơ 3:10-12", "Khải huyền 20:10-15"]
        },
        "ot_shadow": "Bụi gai cháy (Xuất 3); Trụ lửa (Xuất 13); Lửa thiêu của lễ Ê-li (1 Các Vua 18); Lửa thợ luyện (Ma-la-chi 3).",
        "nt_fulfillment": "Báp-tem bằng lửa (Ma-thi-ơ 3:11); Lưỡi lửa Lễ Ngũ Tuần (Công vụ 2:3); Lửa thử nghiệm công việc (1 Cô-rinh-tô 3).",
        "key_passages": ["Xuất Ê-díp-tô ký 3:2-5", "1 Các Vua 18:38", "Công vụ 2:1-4", "1 Cô-rinh-tô 3:13-15", "Khải huyền 20:10-15"],
        "hermeneutical_notes": "Ngọn lửa vừa mang chức năng cứu rỗi thanh luyện vàng ròng đức tin, vừa là công cụ phán xét hủy diệt rơm rác tội lỗi không thể dập tắt."
    },
    {
        "id": "leaven",
        "title_vi": "Men & Lễ Bánh Không Men (Leaven / Yeast)",
        "icon": "fa-biohazard",
        "symbol_category": "Yếu tố Lên Men & Sự Biến Đổi",
        "search_keywords": ["men", "bánh không men", "dậy bột", "tẩy trừ men", "men pha-ri-si"],
        "theological_meaning": "Hình ảnh ẩn dụ thường chỉ tội lỗi thầm kín, thói đạo đức giả và giáo lý sai lệch có tính lây lan hủy hoại; đôi khi mô tả sức mạnh thẩm thấu của Nước Trời.",
        "epoch_1_ot": {
            "name": "Thời Kỳ Cựu Ước",
            "phase_type": "Lời Hứa & Hình Bóng Tiên Tri (Shadows & Types)",
            "description": "Lệnh nghiêm ngặt dọn sạch mọi men ra khỏi nhà trước Lễ Vượt Qua và ăn Bánh Không Men trong 7 ngày (Xuất 12:15, 13:7); Cấm dùng men trong bất kỳ của lễ thiêu nào dâng lên Đức Chúa Trời (Lê-vi 2:11).",
            "passages": ["Xuất Ê-díp-tô ký 12:15-20", "Xuất Ê-díp-tô ký 13:6-7", "Lê-vi ký 2:11"]
        },
        "epoch_2_incarnation": {
            "name": "Thời Kỳ Giáng Trần",
            "phase_type": "Nhập Thể, Thập Tự & Ứng Nghiệm (First Coming & Fulfillment)",
            "description": "Chúa Giê-xu cảnh báo: 'Hãy coi chừng men của người Pha-ri-si (thói giả hình) và Sa-đu-sê (sự vô tín/tà giáo)' (Ma-thi-ơ 16:6-12; Lu-ca 12:1); Phao-lô nhắc nhở: 'Một chút men làm dậy cả đống bột... Hãy tẩy trừ men cũ đi để trở nên bột mới không men' (1 Cô-rinh-tô 5:6-8; Ga-la-ti 5:9).",
            "passages": ["Ma-thi-ơ 16:6-12", "Lu-ca 12:1", "1 Cô-rinh-tô 5:6-8", "Ga-la-ti 5:9"]
        },
        "epoch_3_parousia": {
            "name": "Thời Kỳ Tái Lâm",
            "phase_type": "Vinh Hiển Đời Đời & Hoàn Tất (Second Coming & Consummation)",
            "description": "Trong Nước Đời Đời và Thành Thánh Giê-ru-sa-lem Mới, mọi sự ô uế, gian dối, giả hình đều bị loại trừ hoàn toàn ra bên ngoài; chỉ những ai giữ mình tinh khiết không hoen ố mới được dự tiệc Nước Trời (Khải 21:8, 27; 22:15).",
            "passages": ["Khải huyền 21:8", "Khải huyền 21:27", "Khải huyền 22:15"]
        },
        "ot_shadow": "Dọn sạch men trong nhà dịp Lễ Vượt Qua; Của lễ không men (Xuất 12; Lê-vi 2).",
        "nt_fulfillment": "Chúa Giê-xu phán coi chừng men Pha-ri-si; Tẩy trừ men cũ tội lỗi (1 Cô-rinh-tô 5:6-8).",
        "key_passages": ["Xuất Ê-díp-tô ký 12:15-20", "Ma-thi-ơ 16:6-12", "1 Cô-rinh-tô 5:6-8", "Khải huyền 21:27"],
        "hermeneutical_notes": "Men hoạt động ngấm ngầm làm biến chất cấu trúc bột từ bên trong; vì vậy Kinh Thánh dùng men để răn đe thái độ thỏa hiệp dung dưỡng những sai trật nhỏ trong đức tin."
    },
    {
        "id": "city_of_refuge",
        "title_vi": "Thành Ẩn Náu & Nơi Nương Náu Thuộc Linh (The Cities of Refuge)",
        "icon": "fa-mountain-city",
        "symbol_category": "Địa Danh Thánh & Sự Che Chở Cứu Rỗi",
        "search_keywords": ["thành ẩn náu", "nơi nương náu", "kẻ ngộ sát", "thầy tế lễ qua đời", "đồn lũy"],
        "theological_meaning": "Hình bóng tiên tri về sự cứu rỗi tuyệt đối trong Đấng Christ: nơi tội nhân nhận ra sự bất toàn được ẩn mình an toàn trước cơn thịnh nộ của luật pháp.",
        "epoch_1_ot": {
            "name": "Thời Kỳ Cựu Ước",
            "phase_type": "Lời Hứa & Hình Bóng Tiên Tri (Shadows & Types)",
            "description": "Đức Chúa Trời truyền lệnh thiết lập 6 Thành Ẩn Náu rải đều hai bên sông Giô-đanh với đường sá thông suốt để kẻ vô tình ngộ sát có thể chạy vào ẩn trốn khỏi kẻ báo thù huyết (Dân số 35:9-34; Giô-suê 20:1-9); Khi thầy tế lễ thượng phẩm qua đời, người ấy được tự do trở về quê hương mình (Dân số 35:25, 28).",
            "passages": ["Dân số ký 35:9-34", "Phục truyền luật lệ ký 19:1-13", "Giô-suê 20:1-9", "Thi thiên 46:1"]
        },
        "epoch_2_incarnation": {
            "name": "Thời Kỳ Giáng Trần",
            "phase_type": "Nhập Thể, Thập Tự & Ứng Nghiệm (First Coming & Fulfillment)",
            "description": "Đấng Christ chính là Thành Ẩn Náu vĩ đại: chúng ta là kẻ chạy trốn tìm nơi nương náu để nắm chắc sự trông cậy đã đặt trước mặt mình, như một cái neo vững chắc của linh hồn (Hê-bơ-rơ 6:18-19); Sự chết của Thầy Tế Lễ Thượng Phẩm Giê-xu giải phóng chúng ta vĩnh viễn khỏi bản án tử hình của luật pháp (Rô-ma 8:1).",
            "passages": ["Rô-ma 8:1", "Hê-bơ-rơ 6:18-20", "Phi-líp 3:9"]
        },
        "epoch_3_parousia": {
            "name": "Thời Kỳ Tái Lâm",
            "phase_type": "Vinh Hiển Đời Đời & Hoàn Tất (Second Coming & Consummation)",
            "description": "Thành Thánh Giê-ru-sa-lem Mới có tường cao vững chắc với 12 cổng luôn mở ngày đêm và thiên sứ canh giữ; không một kẻ thù, án phạt hay bóng dáng tử thần nào có thể xâm nhập, dân sự được che chở an ninh tuyệt đối muôn đời (Khải 21:10-27).",
            "passages": ["Khải huyền 21:10-27", "Khải huyền 22:14-15"]
        },
        "ot_shadow": "6 Thành Ẩn Náu cho kẻ ngộ sát (Dân số 35; Giô-suê 20).",
        "nt_fulfillment": "Chạy đến nương náu trong Đấng Christ làm neo linh hồn (Hê-bơ-rơ 6:18-19; Rô-ma 8:1).",
        "key_passages": ["Dân số ký 35:9-34", "Giô-suê 20:1-9", "Hê-bơ-rơ 6:18-20", "Khải huyền 21:10-27"],
        "hermeneutical_notes": "Điểm tương đồng và vượt trội: Thành ẩn náu xưa chỉ cứu kẻ ngộ sát vô tình; nhưng Chúa Giê-xu cứu chuộc cả những tội nhân có chủ ý nếu họ thật lòng ăn năn và chạy đến nương náu nơi Thập tự giá."
    }
]

out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "metaphors-database.json")
out_path = os.path.abspath(out_path)

with open(out_path, "w", encoding="utf-8") as f:
    json.dump(metaphors_data, f, ensure_ascii=False, indent=2)

print(f"SUCCESS: Đã cập nhật thành công {len(metaphors_data)} biểu tượng 3 Thời Kỳ vào {out_path}")
