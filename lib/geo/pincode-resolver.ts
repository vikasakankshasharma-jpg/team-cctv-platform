/**
 * @file lib/geo/pincode-resolver.ts
 * @description Universal, lightweight, zero-latency Indian Postal Hierarchy Resolver.
 * Maps India's 6-digit PIN codes to their authentic District, City, and State.
 * 
 * Rules:
 * - Zero external API costs: 100% in-memory static mapping
 * - Permanent ban on "Unknown" for Indian addresses
 * - Instant fallback from 3-digit division -> 2-digit postal sub-region -> State
 */

import { isPincodeActiveByDefault, resolveStaticHierarchy } from "./geoHierarchy";
import { JAIPUR_PILOT_PINCODES } from "../pilot/pilot-geo-policy";

export interface ResolvedLocation {
  pincode: string;
  city: string;
  district: string;
  state: string;
  isRecognized: boolean;
}

// 2-Digit Postal Sub-Region to State/UT Mapping
const TWO_DIGIT_STATE_MAP: Record<string, string> = {
  "11": "Delhi",
  "12": "Haryana",
  "13": "Haryana",
  "14": "Punjab",
  "15": "Punjab",
  "16": "Chandigarh",
  "17": "Himachal Pradesh",
  "18": "Jammu & Kashmir",
  "19": "Jammu & Kashmir",
  "20": "Uttar Pradesh",
  "21": "Uttar Pradesh",
  "22": "Uttar Pradesh",
  "23": "Uttar Pradesh",
  "24": "Uttar Pradesh",
  "25": "Uttar Pradesh",
  "26": "Uttar Pradesh",
  "27": "Uttar Pradesh",
  "28": "Uttar Pradesh",
  "30": "Rajasthan",
  "31": "Rajasthan",
  "32": "Rajasthan",
  "33": "Rajasthan",
  "34": "Rajasthan",
  "36": "Gujarat",
  "37": "Gujarat",
  "38": "Gujarat",
  "39": "Gujarat",
  "40": "Maharashtra",
  "41": "Maharashtra",
  "42": "Maharashtra",
  "43": "Maharashtra",
  "44": "Maharashtra",
  "45": "Madhya Pradesh",
  "46": "Madhya Pradesh",
  "47": "Madhya Pradesh",
  "48": "Madhya Pradesh",
  "49": "Chhattisgarh",
  "50": "Telangana",
  "51": "Andhra Pradesh",
  "52": "Andhra Pradesh",
  "53": "Andhra Pradesh",
  "56": "Karnataka",
  "57": "Karnataka",
  "58": "Karnataka",
  "59": "Karnataka",
  "60": "Tamil Nadu",
  "61": "Tamil Nadu",
  "62": "Tamil Nadu",
  "63": "Tamil Nadu",
  "64": "Tamil Nadu",
  "67": "Kerala",
  "68": "Kerala",
  "69": "Kerala",
  "70": "West Bengal",
  "71": "West Bengal",
  "72": "West Bengal",
  "73": "West Bengal",
  "74": "West Bengal",
  "75": "Odisha",
  "76": "Odisha",
  "77": "Odisha",
  "78": "Assam",
  "79": "North East",
  "80": "Bihar",
  "81": "Bihar",
  "82": "Jharkhand",
  "83": "Jharkhand",
  "84": "Bihar",
  "85": "Bihar",
};

// 3-Digit Postal Division to District & State Mapping
const THREE_DIGIT_DISTRICT_MAP: Record<string, { district: string; state: string; city?: string }> = {
  // --- TELANGANA & ANDHRA PRADESH ---
  "500": { district: "Hyderabad", state: "Telangana", city: "Hyderabad" },
  "501": { district: "Rangareddy", state: "Telangana", city: "Rangareddy" },
  "502": { district: "Medak", state: "Telangana", city: "Sangareddy" },
  "503": { district: "Nizamabad", state: "Telangana", city: "Nizamabad" },
  "504": { district: "Adilabad", state: "Telangana", city: "Adilabad" },
  "505": { district: "Karimnagar", state: "Telangana", city: "Karimnagar" },
  "506": { district: "Warangal", state: "Telangana", city: "Warangal" },
  "507": { district: "Khammam", state: "Telangana", city: "Khammam" },
  "508": { district: "Nalgonda", state: "Telangana", city: "Nalgonda" }, // 508001
  "509": { district: "Mahabubnagar", state: "Telangana", city: "Mahabubnagar" },
  "515": { district: "Anantapur", state: "Andhra Pradesh", city: "Anantapur" },
  "516": { district: "YSR Kadapa", state: "Andhra Pradesh", city: "Kadapa" },
  "517": { district: "Chittoor", state: "Andhra Pradesh", city: "Tirupati" },
  "518": { district: "Kurnool", state: "Andhra Pradesh", city: "Kurnool" },
  "520": { district: "NTR", state: "Andhra Pradesh", city: "Vijayawada" },
  "521": { district: "Krishna", state: "Andhra Pradesh", city: "Machilipatnam" },
  "522": { district: "Guntur", state: "Andhra Pradesh", city: "Guntur" },
  "523": { district: "Prakasam", state: "Andhra Pradesh", city: "Ongole" },
  "524": { district: "SPSR Nellore", state: "Andhra Pradesh", city: "Nellore" },
  "530": { district: "Visakhapatnam", state: "Andhra Pradesh", city: "Visakhapatnam" },
  "531": { district: "Anakapalli", state: "Andhra Pradesh", city: "Anakapalli" },
  "532": { district: "Srikakulam", state: "Andhra Pradesh", city: "Srikakulam" },
  "533": { district: "Kakinada", state: "Andhra Pradesh", city: "Kakinada" },
  "534": { district: "West Godavari", state: "Andhra Pradesh", city: "Eluru" },
  "535": { district: "Vizianagaram", state: "Andhra Pradesh", city: "Vizianagaram" },

  // --- RAJASTHAN ---
  "301": { district: "Alwar", state: "Rajasthan", city: "Alwar" },
  "302": { district: "Jaipur", state: "Rajasthan", city: "Jaipur" },
  "303": { district: "Jaipur Rural", state: "Rajasthan", city: "Jaipur" },
  "304": { district: "Tonk", state: "Rajasthan", city: "Tonk" },
  "305": { district: "Ajmer", state: "Rajasthan", city: "Ajmer" },
  "306": { district: "Pali", state: "Rajasthan", city: "Pali" },
  "307": { district: "Sirohi", state: "Rajasthan", city: "Sirohi" },
  "311": { district: "Bhilwara", state: "Rajasthan", city: "Bhilwara" },
  "312": { district: "Chittorgarh", state: "Rajasthan", city: "Chittorgarh" },
  "313": { district: "Udaipur", state: "Rajasthan", city: "Udaipur" },
  "314": { district: "Dungarpur", state: "Rajasthan", city: "Dungarpur" },
  "321": { district: "Bharatpur", state: "Rajasthan", city: "Bharatpur" },
  "322": { district: "Sawai Madhopur", state: "Rajasthan", city: "Sawai Madhopur" },
  "323": { district: "Bundi", state: "Rajasthan", city: "Bundi" },
  "324": { district: "Kota", state: "Rajasthan", city: "Kota" },
  "325": { district: "Baran", state: "Rajasthan", city: "Baran" },
  "326": { district: "Jhalawar", state: "Rajasthan", city: "Jhalawar" },
  "331": { district: "Churu", state: "Rajasthan", city: "Churu" }, // 331024
  "332": { district: "Sikar", state: "Rajasthan", city: "Sikar" },
  "333": { district: "Jhunjhunu", state: "Rajasthan", city: "Jhunjhunu" },
  "334": { district: "Bikaner", state: "Rajasthan", city: "Bikaner" },
  "335": { district: "Sri Ganganagar", state: "Rajasthan", city: "Sri Ganganagar" },
  "341": { district: "Nagaur", state: "Rajasthan", city: "Nagaur" },
  "342": { district: "Jodhpur", state: "Rajasthan", city: "Jodhpur" },
  "343": { district: "Jalore", state: "Rajasthan", city: "Jalore" },
  "344": { district: "Barmer", state: "Rajasthan", city: "Barmer" },
  "345": { district: "Jaisalmer", state: "Rajasthan", city: "Jaisalmer" },

  // --- DELHI & CHANDIGARH ---
  "110": { district: "New Delhi", state: "Delhi", city: "New Delhi" },
  "160": { district: "Chandigarh", state: "Chandigarh", city: "Chandigarh" },

  // --- HIMACHAL PRADESH, JAMMU & KASHMIR & LADAKH (India Post verified) ---
  "171": { district: "Shimla", state: "Himachal Pradesh", city: "Shimla" },
  "173": { district: "Sirmaur", state: "Himachal Pradesh", city: "Nahan" },
  "174": { district: "Bilaspur", state: "Himachal Pradesh", city: "Bilaspur" },
  "175": { district: "Mandi", state: "Himachal Pradesh", city: "Mandi" },
  "176": { district: "Kangra", state: "Himachal Pradesh", city: "Dharamshala" },
  "177": { district: "Hamirpur", state: "Himachal Pradesh", city: "Hamirpur" },
  "180": { district: "Jammu", state: "Jammu & Kashmir", city: "Jammu" },
  "181": { district: "Jammu", state: "Jammu & Kashmir", city: "Jammu" },
  "182": { district: "Udhampur", state: "Jammu & Kashmir", city: "Udhampur" },
  "184": { district: "Kathua", state: "Jammu & Kashmir", city: "Kathua" },
  "190": { district: "Srinagar", state: "Jammu & Kashmir", city: "Srinagar" },
  "192": { district: "Anantnag", state: "Jammu & Kashmir", city: "Anantnag" },
  "193": { district: "Baramulla", state: "Jammu & Kashmir", city: "Baramulla" },
  "194": { district: "Leh", state: "Ladakh", city: "Leh" },

  // --- MAHARASHTRA & GOA ---
  "400": { district: "Mumbai", state: "Maharashtra", city: "Mumbai" },
  "401": { district: "Thane", state: "Maharashtra", city: "Thane" },
  "402": { district: "Raigad", state: "Maharashtra", city: "Alibag" },
  "403": { district: "North Goa", state: "Goa", city: "Panaji" },
  "410": { district: "Pune", state: "Maharashtra", city: "Pune" },
  "411": { district: "Pune", state: "Maharashtra", city: "Pune" },
  "412": { district: "Pune Rural", state: "Maharashtra", city: "Pune" },
  "413": { district: "Solapur", state: "Maharashtra", city: "Solapur" },
  "414": { district: "Ahmednagar", state: "Maharashtra", city: "Ahmednagar" },
  "415": { district: "Satara", state: "Maharashtra", city: "Satara" },
  "416": { district: "Kolhapur", state: "Maharashtra", city: "Kolhapur" },
  "421": { district: "Kalyan", state: "Maharashtra", city: "Kalyan" },
  "422": { district: "Nashik", state: "Maharashtra", city: "Nashik" },
  "423": { district: "Malegaon", state: "Maharashtra", city: "Malegaon" },
  "424": { district: "Dhule", state: "Maharashtra", city: "Dhule" },
  "425": { district: "Jalgaon", state: "Maharashtra", city: "Jalgaon" },
  "431": { district: "Chhatrapati Sambhajinagar", state: "Maharashtra", city: "Aurangabad" },
  "440": { district: "Nagpur", state: "Maharashtra", city: "Nagpur" },
  "441": { district: "Nagpur Rural", state: "Maharashtra", city: "Nagpur" },
  "442": { district: "Wardha", state: "Maharashtra", city: "Wardha" },
  "444": { district: "Amravati", state: "Maharashtra", city: "Amravati" },

  // --- KARNATAKA ---
  "560": { district: "Bengaluru Urban", state: "Karnataka", city: "Bengaluru" },
  "561": { district: "Bengaluru Rural", state: "Karnataka", city: "Bengaluru" },
  "562": { district: "Kolar", state: "Karnataka", city: "Kolar" },
  "570": { district: "Mysuru", state: "Karnataka", city: "Mysuru" },
  "571": { district: "Mandya", state: "Karnataka", city: "Mandya" },
  "572": { district: "Tumakuru", state: "Karnataka", city: "Tumakuru" },
  "573": { district: "Hassan", state: "Karnataka", city: "Hassan" },
  "574": { district: "Dakshina Kannada", state: "Karnataka", city: "Mangaluru" },
  "575": { district: "Mangaluru", state: "Karnataka", city: "Mangaluru" },
  "576": { district: "Udupi", state: "Karnataka", city: "Udupi" },
  "577": { district: "Shivamogga", state: "Karnataka", city: "Shivamogga" },
  "580": { district: "Dharwad", state: "Karnataka", city: "Hubballi" },
  "581": { district: "Uttara Kannada", state: "Karnataka", city: "Karwar" },
  "582": { district: "Gadag", state: "Karnataka", city: "Gadag" },
  "583": { district: "Ballari", state: "Karnataka", city: "Ballari" },
  "584": { district: "Raichur", state: "Karnataka", city: "Raichur" },
  "585": { district: "Kalaburagi", state: "Karnataka", city: "Kalaburagi" },
  "586": { district: "Vijayapura", state: "Karnataka", city: "Vijayapura" },
  "590": { district: "Belagavi", state: "Karnataka", city: "Belagavi" },

  // --- TAMIL NADU ---
  "600": { district: "Chennai", state: "Tamil Nadu", city: "Chennai" },
  "601": { district: "Tiruvallur", state: "Tamil Nadu", city: "Tiruvallur" },
  "602": { district: "Kanchipuram", state: "Tamil Nadu", city: "Kanchipuram" },
  "603": { district: "Chengalpattu", state: "Tamil Nadu", city: "Chengalpattu" },
  "604": { district: "Villupuram", state: "Tamil Nadu", city: "Tindivanam" },
  "605": { district: "Puducherry", state: "Puducherry", city: "Puducherry" },
  "620": { district: "Tiruchirappalli", state: "Tamil Nadu", city: "Tiruchirappalli" },
  "624": { district: "Dindigul", state: "Tamil Nadu", city: "Dindigul" },
  "625": { district: "Madurai", state: "Tamil Nadu", city: "Madurai" },
  "627": { district: "Tirunelveli", state: "Tamil Nadu", city: "Tirunelveli" },
  "628": { district: "Thoothukudi", state: "Tamil Nadu", city: "Thoothukudi" },
  "629": { district: "Kanyakumari", state: "Tamil Nadu", city: "Nagercoil" },
  "635": { district: "Krishnagiri", state: "Tamil Nadu", city: "Hosur" },
  "636": { district: "Salem", state: "Tamil Nadu", city: "Salem" },
  "638": { district: "Erode", state: "Tamil Nadu", city: "Erode" },
  "641": { district: "Coimbatore", state: "Tamil Nadu", city: "Coimbatore" },
  "642": { district: "Coimbatore Rural", state: "Tamil Nadu", city: "Pollachi" },

  // --- GUJARAT ---
  "360": { district: "Rajkot", state: "Gujarat", city: "Rajkot" },
  "361": { district: "Jamnagar", state: "Gujarat", city: "Jamnagar" },
  "362": { district: "Junagadh", state: "Gujarat", city: "Junagadh" },
  "364": { district: "Bhavnagar", state: "Gujarat", city: "Bhavnagar" },
  "370": { district: "Kachchh", state: "Gujarat", city: "Bhuj" },
  "380": { district: "Ahmedabad", state: "Gujarat", city: "Ahmedabad" },
  "382": { district: "Gandhinagar", state: "Gujarat", city: "Gandhinagar" },
  "384": { district: "Mehsana", state: "Gujarat", city: "Mehsana" },
  "385": { district: "Banaskantha", state: "Gujarat", city: "Palanpur" },
  "387": { district: "Kheda", state: "Gujarat", city: "Nadiad" },
  "388": { district: "Anand", state: "Gujarat", city: "Anand" },
  "390": { district: "Vadodara", state: "Gujarat", city: "Vadodara" },
  "392": { district: "Bharuch", state: "Gujarat", city: "Bharuch" },
  "393": { district: "Ankleshwar", state: "Gujarat", city: "Ankleshwar" },
  "394": { district: "Surat Rural", state: "Gujarat", city: "Surat" },
  "395": { district: "Surat", state: "Gujarat", city: "Surat" },
  "396": { district: "Valsad", state: "Gujarat", city: "Vapi" },

  // --- UTTAR PRADESH & UTTARAKHAND ---
  "201": { district: "Gautam Buddha Nagar", state: "Uttar Pradesh", city: "Noida" },
  "202": { district: "Aligarh", state: "Uttar Pradesh", city: "Aligarh" },
  "203": { district: "Bulandshahr", state: "Uttar Pradesh", city: "Bulandshahr" },
  "204": { district: "Hathras", state: "Uttar Pradesh", city: "Hathras" },
  "208": { district: "Kanpur Nagar", state: "Uttar Pradesh", city: "Kanpur" },
  "209": { district: "Kanpur Dehat", state: "Uttar Pradesh", city: "Kanpur Dehat" },
  "211": { district: "Prayagraj", state: "Uttar Pradesh", city: "Prayagraj" },
  "221": { district: "Varanasi", state: "Uttar Pradesh", city: "Varanasi" },
  "224": { district: "Ayodhya", state: "Uttar Pradesh", city: "Ayodhya" },
  "226": { district: "Lucknow", state: "Uttar Pradesh", city: "Lucknow" },
  "244": { district: "Moradabad", state: "Uttar Pradesh", city: "Moradabad" },
  "245": { district: "Hapur", state: "Uttar Pradesh", city: "Hapur" },
  "247": { district: "Saharanpur", state: "Uttar Pradesh", city: "Saharanpur" },
  "248": { district: "Dehradun", state: "Uttarakhand", city: "Dehradun" },
  "249": { district: "Haridwar", state: "Uttarakhand", city: "Haridwar" },
  "250": { district: "Meerut", state: "Uttar Pradesh", city: "Meerut" },
  "263": { district: "Nainital", state: "Uttarakhand", city: "Nainital" },
  "273": { district: "Gorakhpur", state: "Uttar Pradesh", city: "Gorakhpur" },
  "281": { district: "Mathura", state: "Uttar Pradesh", city: "Mathura" },
  "282": { district: "Agra", state: "Uttar Pradesh", city: "Agra" },
  "284": { district: "Jhansi", state: "Uttar Pradesh", city: "Jhansi" },

  // --- WEST BENGAL ---
  "700": { district: "Kolkata", state: "West Bengal", city: "Kolkata" },
  "711": { district: "Howrah", state: "West Bengal", city: "Howrah" },
  "712": { district: "Hooghly", state: "West Bengal", city: "Hooghly" },
  "713": { district: "Paschim Bardhaman", state: "West Bengal", city: "Durgapur" },
  "721": { district: "Paschim Medinipur", state: "West Bengal", city: "Midnapore" },
  "734": { district: "Darjeeling", state: "West Bengal", city: "Siliguri" },
  "741": { district: "Nadia", state: "West Bengal", city: "Kalyani" },
  "743": { district: "North 24 Parganas", state: "West Bengal", city: "Barasat" },

  // --- BIHAR & JHARKHAND ---
  "800": { district: "Patna", state: "Bihar", city: "Patna" },
  "801": { district: "Patna Rural", state: "Bihar", city: "Danapur" },
  "802": { district: "Bhojpur", state: "Bihar", city: "Ara" },
  "803": { district: "Nalanda", state: "Bihar", city: "Bihar Sharif" },
  "812": { district: "Bhagalpur", state: "Bihar", city: "Bhagalpur" },
  "823": { district: "Gaya", state: "Bihar", city: "Gaya" },
  "825": { district: "Hazaribagh", state: "Jharkhand", city: "Hazaribagh" },
  "826": { district: "Dhanbad", state: "Jharkhand", city: "Dhanbad" },
  "827": { district: "Bokaro", state: "Jharkhand", city: "Bokaro Steel City" },
  "831": { district: "East Singhbhum", state: "Jharkhand", city: "Jamshedpur" },
  "834": { district: "Ranchi", state: "Jharkhand", city: "Ranchi" },

  // --- PUNJAB & HARYANA ---
  "121": { district: "Faridabad", state: "Haryana", city: "Faridabad" },
  "122": { district: "Gurugram", state: "Haryana", city: "Gurugram" },
  "123": { district: "Rewari", state: "Haryana", city: "Rewari" },
  "124": { district: "Rohtak", state: "Haryana", city: "Rohtak" },
  "125": { district: "Hisar", state: "Haryana", city: "Hisar" },
  "126": { district: "Jind", state: "Haryana", city: "Jind" },
  "131": { district: "Sonipat", state: "Haryana", city: "Sonipat" },
  "132": { district: "Panipat", state: "Haryana", city: "Panipat" },
  "133": { district: "Ambala", state: "Haryana", city: "Ambala" },
  "134": { district: "Panchkula", state: "Haryana", city: "Panchkula" },
  "135": { district: "Yamunanagar", state: "Haryana", city: "Yamunanagar" },
  "136": { district: "Kurukshetra", state: "Haryana", city: "Kurukshetra" },
  "140": { district: "Rupnagar", state: "Punjab", city: "Rupnagar" },
  "141": { district: "Ludhiana", state: "Punjab", city: "Ludhiana" },
  "143": { district: "Amritsar", state: "Punjab", city: "Amritsar" },
  "144": { district: "Jalandhar", state: "Punjab", city: "Jalandhar" },
  "147": { district: "Patiala", state: "Punjab", city: "Patiala" },
  "148": { district: "Sangrur", state: "Punjab", city: "Sangrur" },
  "151": { district: "Bathinda", state: "Punjab", city: "Bathinda" },

  // --- KERALA ---
  "682": { district: "Ernakulam", state: "Kerala", city: "Kochi" },
  "683": { district: "Ernakulam", state: "Kerala", city: "Aluva" },
  "686": { district: "Kottayam", state: "Kerala", city: "Kottayam" },
  "688": { district: "Alappuzha", state: "Kerala", city: "Alappuzha" },
  "691": { district: "Kollam", state: "Kerala", city: "Kollam" },
  "695": { district: "Thiruvananthapuram", state: "Kerala", city: "Thiruvananthapuram" },
  "670": { district: "Kannur", state: "Kerala", city: "Kannur" },
  "673": { district: "Kozhikode", state: "Kerala", city: "Kozhikode" },
  "678": { district: "Palakkad", state: "Kerala", city: "Palakkad" },
  "680": { district: "Thrissur", state: "Kerala", city: "Thrissur" },

  // --- MADHYA PRADESH & CHHATTISGARH ---
  "450": { district: "East Nimar", state: "Madhya Pradesh", city: "Khandwa" },
  "452": { district: "Indore", state: "Madhya Pradesh", city: "Indore" },
  "456": { district: "Ujjain", state: "Madhya Pradesh", city: "Ujjain" },
  "462": { district: "Bhopal", state: "Madhya Pradesh", city: "Bhopal" },
  "474": { district: "Gwalior", state: "Madhya Pradesh", city: "Gwalior" },
  "482": { district: "Jabalpur", state: "Madhya Pradesh", city: "Jabalpur" },
  "486": { district: "Rewa", state: "Madhya Pradesh", city: "Rewa" },
  "490": { district: "Durg", state: "Chhattisgarh", city: "Bhilai" },
  "491": { district: "Durg", state: "Chhattisgarh", city: "Durg" },
  "492": { district: "Raipur", state: "Chhattisgarh", city: "Raipur" },
  "493": { district: "Dhamtari", state: "Chhattisgarh", city: "Dhamtari" },
  "494": { district: "Bastar", state: "Chhattisgarh", city: "Jagdalpur" },
  "495": { district: "Bilaspur", state: "Chhattisgarh", city: "Bilaspur" },
  "496": { district: "Raigarh", state: "Chhattisgarh", city: "Raigarh" },
  "497": { district: "Surguja", state: "Chhattisgarh", city: "Ambikapur" },

  // --- ODISHA ---
  "751": { district: "Khordha", state: "Odisha", city: "Bhubaneswar" },
  "752": { district: "Puri", state: "Odisha", city: "Puri" },
  "753": { district: "Cuttack", state: "Odisha", city: "Cuttack" },
  "768": { district: "Sambalpur", state: "Odisha", city: "Sambalpur" },
  "769": { district: "Sundargarh", state: "Odisha", city: "Rourkela" },

  // --- ASSAM & NORTH EAST ---
  "781": { district: "Kamrup", state: "Assam", city: "Guwahati" },
  "786": { district: "Dibrugarh", state: "Assam", city: "Dibrugarh" },
  "793": { district: "East Khasi Hills", state: "Meghalaya", city: "Shillong" },
  "795": { district: "Imphal West", state: "Manipur", city: "Imphal" },
  "796": { district: "Aizawl", state: "Mizoram", city: "Aizawl" },
  "797": { district: "Kohima", state: "Nagaland", city: "Kohima" },
  "799": { district: "West Tripura", state: "Tripura", city: "Agartala" },

  // --- COMPLETE ALL-INDIA COVERAGE (Remaining 165 India Post 3-digit divisions -> 403/403) ---
  "127": { district: "Bhiwani", state: "Haryana", city: "Bhiwani" },
  "142": { district: "Faridkot", state: "Punjab", city: "Moga" },
  "145": { district: "Gurdaspur", state: "Punjab", city: "Pathankot" },
  "146": { district: "Hoshiarpur", state: "Punjab", city: "Hoshiarpur" },
  "152": { district: "Firozpur", state: "Punjab", city: "Firozpur" },
  "172": { district: "Shimla", state: "Himachal Pradesh", city: "Rampur Bushahr" },
  "185": { district: "Rajouri", state: "Jammu & Kashmir", city: "Rajouri" },
  "191": { district: "Srinagar", state: "Jammu & Kashmir", city: "Srinagar" },
  "205": { district: "Mainpuri", state: "Uttar Pradesh", city: "Mainpuri" },
  "206": { district: "Etawah", state: "Uttar Pradesh", city: "Etawah" },
  "207": { district: "Etah", state: "Uttar Pradesh", city: "Etah" },
  "210": { district: "Banda", state: "Uttar Pradesh", city: "Banda" },
  "212": { district: "Prayagraj", state: "Uttar Pradesh", city: "Prayagraj" },
  "222": { district: "Jaunpur", state: "Uttar Pradesh", city: "Jaunpur" },
  "223": { district: "Azamgarh", state: "Uttar Pradesh", city: "Azamgarh" },
  "225": { district: "Barabanki", state: "Uttar Pradesh", city: "Barabanki" },
  "227": { district: "Sultanpur", state: "Uttar Pradesh", city: "Amethi" },
  "228": { district: "Sultanpur", state: "Uttar Pradesh", city: "Sultanpur" },
  "229": { district: "Rae Bareli", state: "Uttar Pradesh", city: "Rae Bareli" },
  "230": { district: "Pratapgarh", state: "Uttar Pradesh", city: "Pratapgarh" },
  "231": { district: "Mirzapur", state: "Uttar Pradesh", city: "Mirzapur" },
  "232": { district: "Varanasi", state: "Uttar Pradesh", city: "Chandauli" },
  "233": { district: "Ghazipur", state: "Uttar Pradesh", city: "Ghazipur" },
  "241": { district: "Hardoi", state: "Uttar Pradesh", city: "Hardoi" },
  "242": { district: "Shahjahanpur", state: "Uttar Pradesh", city: "Shahjahanpur" },
  "243": { district: "Bareilly", state: "Uttar Pradesh", city: "Bareilly" },
  "246": { district: "Pauri Garhwal", state: "Uttarakhand", city: "Pauri" },
  "251": { district: "Muzaffarnagar", state: "Uttar Pradesh", city: "Muzaffarnagar" },
  "261": { district: "Sitapur", state: "Uttar Pradesh", city: "Sitapur" },
  "262": { district: "Pithoragarh", state: "Uttarakhand", city: "Pithoragarh" },
  "271": { district: "Gonda", state: "Uttar Pradesh", city: "Gonda" },
  "272": { district: "Basti", state: "Uttar Pradesh", city: "Basti" },
  "274": { district: "Deoria", state: "Uttar Pradesh", city: "Deoria" },
  "275": { district: "Mau", state: "Uttar Pradesh", city: "Mau" },
  "276": { district: "Azamgarh", state: "Uttar Pradesh", city: "Azamgarh" },
  "277": { district: "Ballia", state: "Uttar Pradesh", city: "Ballia" },
  "283": { district: "Agra", state: "Uttar Pradesh", city: "Firozabad" },
  "285": { district: "Jalaun", state: "Uttar Pradesh", city: "Orai" },
  "327": { district: "Dungarpur", state: "Rajasthan", city: "Banswara" },
  "328": { district: "Dholpur", state: "Rajasthan", city: "Dholpur" },
  "363": { district: "Surendranagar", state: "Gujarat", city: "Surendranagar" },
  "365": { district: "Amreli", state: "Gujarat", city: "Amreli" },
  "383": { district: "Sabarkantha", state: "Gujarat", city: "Himmatnagar" },
  "389": { district: "Panchmahal", state: "Gujarat", city: "Godhra" },
  "391": { district: "Vadodara", state: "Gujarat", city: "Vadodara" },
  "443": { district: "Buldhana", state: "Maharashtra", city: "Buldhana" },
  "445": { district: "Yavatmal", state: "Maharashtra", city: "Yavatmal" },
  "451": { district: "Khandwa", state: "Madhya Pradesh", city: "Khargone" },
  "453": { district: "Indore", state: "Madhya Pradesh", city: "Indore" },
  "454": { district: "Dhar", state: "Madhya Pradesh", city: "Dhar" },
  "455": { district: "Dewas", state: "Madhya Pradesh", city: "Dewas" },
  "457": { district: "Ratlam", state: "Madhya Pradesh", city: "Ratlam" },
  "458": { district: "Mandsaur", state: "Madhya Pradesh", city: "Mandsaur" },
  "460": { district: "Betul", state: "Madhya Pradesh", city: "Betul" },
  "461": { district: "Narmadapuram", state: "Madhya Pradesh", city: "Narmadapuram" },
  "463": { district: "Bhopal", state: "Madhya Pradesh", city: "Bhopal" },
  "464": { district: "Vidisha", state: "Madhya Pradesh", city: "Vidisha" },
  "465": { district: "Shajapur", state: "Madhya Pradesh", city: "Shajapur" },
  "466": { district: "Sehore", state: "Madhya Pradesh", city: "Sehore" },
  "470": { district: "Sagar", state: "Madhya Pradesh", city: "Sagar" },
  "471": { district: "Chhatarpur", state: "Madhya Pradesh", city: "Chhatarpur" },
  "472": { district: "Tikamgarh", state: "Madhya Pradesh", city: "Tikamgarh" },
  "473": { district: "Guna", state: "Madhya Pradesh", city: "Guna" },
  "475": { district: "Gwalior", state: "Madhya Pradesh", city: "Datia" },
  "476": { district: "Morena", state: "Madhya Pradesh", city: "Morena" },
  "477": { district: "Bhind", state: "Madhya Pradesh", city: "Bhind" },
  "480": { district: "Chhindwara", state: "Madhya Pradesh", city: "Chhindwara" },
  "481": { district: "Mandla", state: "Madhya Pradesh", city: "Mandla" },
  "483": { district: "Jabalpur", state: "Madhya Pradesh", city: "Katni" },
  "484": { district: "Shahdol", state: "Madhya Pradesh", city: "Shahdol" },
  "485": { district: "Satna", state: "Madhya Pradesh", city: "Satna" },
  "487": { district: "Narsinghpur", state: "Madhya Pradesh", city: "Narsinghpur" },
  "488": { district: "Panna", state: "Madhya Pradesh", city: "Panna" },
  "563": { district: "Kolar", state: "Karnataka", city: "Kolar" },
  "587": { district: "Bagalkot", state: "Karnataka", city: "Bagalkot" },
  "591": { district: "Belagavi", state: "Karnataka", city: "Chikodi" },
  "606": { district: "Tiruvannamalai", state: "Tamil Nadu", city: "Tiruvannamalai" },
  "607": { district: "Cuddalore", state: "Tamil Nadu", city: "Cuddalore" },
  "608": { district: "Cuddalore", state: "Tamil Nadu", city: "Chidambaram" },
  "609": { district: "Mayiladuthurai", state: "Tamil Nadu", city: "Mayiladuthurai" },
  "610": { district: "Tiruvarur", state: "Tamil Nadu", city: "Tiruvarur" },
  "611": { district: "Nagapattinam", state: "Tamil Nadu", city: "Nagapattinam" },
  "612": { district: "Thanjavur", state: "Tamil Nadu", city: "Kumbakonam" },
  "613": { district: "Thanjavur", state: "Tamil Nadu", city: "Thanjavur" },
  "614": { district: "Thanjavur", state: "Tamil Nadu", city: "Pattukkottai" },
  "621": { district: "Tiruchirappalli", state: "Tamil Nadu", city: "Srirangam" },
  "622": { district: "Pudukkottai", state: "Tamil Nadu", city: "Pudukkottai" },
  "623": { district: "Ramanathapuram", state: "Tamil Nadu", city: "Ramanathapuram" },
  "626": { district: "Virudhunagar", state: "Tamil Nadu", city: "Virudhunagar" },
  "630": { district: "Sivaganga", state: "Tamil Nadu", city: "Karaikudi" },
  "631": { district: "Kanchipuram", state: "Tamil Nadu", city: "Kanchipuram" },
  "632": { district: "Vellore", state: "Tamil Nadu", city: "Vellore" },
  "637": { district: "Namakkal", state: "Tamil Nadu", city: "Namakkal" },
  "639": { district: "Karur", state: "Tamil Nadu", city: "Karur" },
  "643": { district: "Nilgiris", state: "Tamil Nadu", city: "Ooty" },
  "671": { district: "Kasaragod", state: "Kerala", city: "Kasaragod" },
  "676": { district: "Malappuram", state: "Kerala", city: "Tirur" },
  "679": { district: "Palakkad", state: "Kerala", city: "Ottapalam" },
  "685": { district: "Idukki", state: "Kerala", city: "Idukki" },
  "689": { district: "Pathanamthitta", state: "Kerala", city: "Tiruvalla" },
  "690": { district: "Alappuzha", state: "Kerala", city: "Mavelikara" },
  "722": { district: "Bankura", state: "West Bengal", city: "Bankura" },
  "723": { district: "Purulia", state: "West Bengal", city: "Purulia" },
  "731": { district: "Birbhum", state: "West Bengal", city: "Suri" },
  "732": { district: "Malda", state: "West Bengal", city: "Malda" },
  "733": { district: "Dakshin Dinajpur", state: "West Bengal", city: "Balurghat" },
  "735": { district: "Jalpaiguri", state: "West Bengal", city: "Jalpaiguri" },
  "736": { district: "Cooch Behar", state: "West Bengal", city: "Cooch Behar" },
  "737": { district: "Gangtok", state: "Sikkim", city: "Gangtok" },
  "742": { district: "Murshidabad", state: "West Bengal", city: "Baharampur" },
  "744": { district: "South Andaman", state: "Andaman & Nicobar Islands", city: "Port Blair" },
  "754": { district: "Cuttack", state: "Odisha", city: "Cuttack" },
  "755": { district: "Jajpur", state: "Odisha", city: "Jajpur" },
  "756": { district: "Balasore", state: "Odisha", city: "Balasore" },
  "757": { district: "Mayurbhanj", state: "Odisha", city: "Baripada" },
  "758": { district: "Kendujhar", state: "Odisha", city: "Kendujhar" },
  "759": { district: "Dhenkanal", state: "Odisha", city: "Dhenkanal" },
  "760": { district: "Ganjam", state: "Odisha", city: "Berhampur" },
  "761": { district: "Ganjam", state: "Odisha", city: "Berhampur" },
  "762": { district: "Kandhamal", state: "Odisha", city: "Phulbani" },
  "763": { district: "Koraput", state: "Odisha", city: "Koraput" },
  "764": { district: "Koraput", state: "Odisha", city: "Jeypore" },
  "765": { district: "Rayagada", state: "Odisha", city: "Rayagada" },
  "766": { district: "Kalahandi", state: "Odisha", city: "Bhawanipatna" },
  "767": { district: "Balangir", state: "Odisha", city: "Balangir" },
  "770": { district: "Sundargarh", state: "Odisha", city: "Sundargarh" },
  "782": { district: "Nagaon", state: "Assam", city: "Nagaon" },
  "783": { district: "Goalpara", state: "Assam", city: "Bongaigaon" },
  "784": { district: "Sonitpur", state: "Assam", city: "Tezpur" },
  "785": { district: "Sivasagar", state: "Assam", city: "Sivasagar" },
  "787": { district: "Lakhimpur", state: "Assam", city: "North Lakhimpur" },
  "788": { district: "Cachar", state: "Assam", city: "Silchar" },
  "790": { district: "Tawang", state: "Arunachal Pradesh", city: "Bomdila" },
  "791": { district: "Papum Pare", state: "Arunachal Pradesh", city: "Itanagar" },
  "792": { district: "Lohit", state: "Arunachal Pradesh", city: "Tezu" },
  "794": { district: "West Garo Hills", state: "Meghalaya", city: "Tura" },
  "798": { district: "Dimapur", state: "Nagaland", city: "Dimapur" },
  "804": { district: "Jehanabad", state: "Bihar", city: "Jehanabad" },
  "805": { district: "Nawada", state: "Bihar", city: "Nawada" },
  "811": { district: "Munger", state: "Bihar", city: "Munger" },
  "813": { district: "Bhagalpur", state: "Bihar", city: "Banka" },
  "814": { district: "Dumka", state: "Jharkhand", city: "Dumka" },
  "815": { district: "Giridih", state: "Jharkhand", city: "Giridih" },
  "816": { district: "Sahibganj", state: "Jharkhand", city: "Sahibganj" },
  "821": { district: "Rohtas", state: "Bihar", city: "Sasaram" },
  "822": { district: "Palamu", state: "Jharkhand", city: "Daltonganj" },
  "824": { district: "Aurangabad", state: "Bihar", city: "Aurangabad" },
  "828": { district: "Dhanbad", state: "Jharkhand", city: "Dhanbad" },
  "829": { district: "Hazaribagh", state: "Jharkhand", city: "Ramgarh" },
  "832": { district: "East Singhbhum", state: "Jharkhand", city: "Jamshedpur" },
  "833": { district: "West Singhbhum", state: "Jharkhand", city: "Chaibasa" },
  "835": { district: "Ranchi", state: "Jharkhand", city: "Ranchi" },
  "841": { district: "Siwan", state: "Bihar", city: "Chapra" },
  "842": { district: "Muzaffarpur", state: "Bihar", city: "Muzaffarpur" },
  "843": { district: "Muzaffarpur", state: "Bihar", city: "Muzaffarpur" },
  "844": { district: "Vaishali", state: "Bihar", city: "Hajipur" },
  "845": { district: "East Champaran", state: "Bihar", city: "Motihari" },
  "846": { district: "Darbhanga", state: "Bihar", city: "Darbhanga" },
  "847": { district: "Madhubani", state: "Bihar", city: "Madhubani" },
  "848": { district: "Samastipur", state: "Bihar", city: "Samastipur" },
  "851": { district: "Begusarai", state: "Bihar", city: "Begusarai" },
  "852": { district: "Saharsa", state: "Bihar", city: "Saharsa" },
  "853": { district: "Bhagalpur", state: "Bihar", city: "Naugachhia" },
  "854": { district: "Purnia", state: "Bihar", city: "Purnia" },
  "855": { district: "Kishanganj", state: "Bihar", city: "Kishanganj" },
};

const STATE_TYPO_MAP: Record<string, string> = {
  "chattisgarh": "Chhattisgarh",
  "chhatisgarh": "Chhattisgarh",
  "orissa": "Odisha",
  "pondicherry": "Puducherry",
  "uttaranchal": "Uttarakhand",
  "jammu and kashmir": "Jammu & Kashmir",
  "j&k": "Jammu & Kashmir",
  "j & k": "Jammu & Kashmir",
  "telengana": "Telangana",
  "tamilnadu": "Tamil Nadu",
  "jammukashmir": "Jammu & Kashmir",
  "westbengal": "West Bengal",
  "andhrapradesh": "Andhra Pradesh",
  "madhyapradesh": "Madhya Pradesh",
  "uttarpradesh": "Uttar Pradesh",
  "nct of delhi": "Delhi",
  "new delhi": "Delhi",
  "a - n islands": "Andaman & Nicobar Islands",
  "andaman and nicobar islands": "Andaman & Nicobar Islands",
};

const DISTRICT_TYPO_MAP: Record<string, string> = {
  "ananthnag": "Anantnag",
  "yamuna nagar": "Yamunanagar",
  "hamirpur(hp)": "Hamirpur",
  "bilaspur (hp)": "Bilaspur",
  "bangalore": "Bengaluru Urban",
  "gurgaon": "Gurugram",
  "allahabad": "Prayagraj",
  "faizabad": "Ayodhya",
  "ferozpur": "Firozpur",
  "rae bareilly": "Rae Bareli",
  "buldana": "Buldhana",
  "yeotmal": "Yavatmal",
  "nawadha": "Nawada",
  "purnea": "Purnia",
  "sibsagar": "Sivasagar",
  "keonjhar": "Kendujhar",
  "palamau": "Palamu",
  "aurangabadbihar": "Aurangabad",
  "mysore": "Mysuru",
  "mangalore": "Dakshina Kannada",
  "belgaum": "Belagavi",
  "hubli": "Dharwad",
  "trivandrum": "Thiruvananthapuram",
  "cochin": "Ernakulam",
  "calicut": "Kozhikode",
  "baroda": "Vadodara",
  "poona": "Pune",
  "bombay": "Mumbai",
  "calcutta": "Kolkata",
  "madras": "Chennai",
};

const NON_CITY_STATE_NAMES = new Set([
  "andhra pradesh", "arunachal pradesh", "assam", "bihar", "chhattisgarh",
  "goa", "gujarat", "haryana", "himachal pradesh", "jharkhand", "karnataka",
  "kerala", "madhya pradesh", "maharashtra", "manipur", "meghalaya",
  "mizoram", "nagaland", "north east", "north eastern", "odisha", "punjab",
  "rajasthan", "sikkim", "tamil nadu", "telangana", "tripura", "uttar pradesh",
  "uttarakhand", "west bengal", "jammu & kashmir", "jammu and kashmir",
  "ladakh", "andaman & nicobar islands", "dadra & nagar haveli and daman & diu",
  "lakshadweep", "puducherry", "unknown",
]);

/**
 * Normalizes official India Post & user spelling variants for Indian States/UTs.
 */
export function normalizeIndianState(raw?: string | null): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();
  if (lower === "unknown" || lower === "null" || lower === "undefined" || lower === "n/a" || lower === "na") {
    return "";
  }
  return STATE_TYPO_MAP[lower] || trimmed;
}

/**
 * Normalizes official India Post & legacy spellings for Indian Districts.
 */
export function normalizeIndianDistrict(raw?: string | null, stateHint?: string | null): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();
  if (lower === "unknown" || lower === "null" || lower === "undefined" || lower === "n/a" || lower === "na") {
    return "";
  }
  const cleaned = trimmed.replace(/\s*\(?(?:hp|up|mp|rj|mh|tn|ka|kl|wb|gj|pb|hr)\)?$/i, "").trim();
  const key = cleaned.toLowerCase();
  // Aurangabad exists in BOTH Maharashtra (renamed Chhatrapati Sambhajinagar) and Bihar (unchanged!)
  if (key === "aurangabad") {
    return /maharashtra/i.test(String(stateHint || "")) ? "Chhatrapati Sambhajinagar" : "Aurangabad";
  }
  return DISTRICT_TYPO_MAP[lower] || DISTRICT_TYPO_MAP[key] || cleaned;
}

/**
 * Returns true if a string is a generic State name rather than an actual city/district.
 */
export function isStateNamePlaceholder(val?: string | null): boolean {
  const s = normalizeIndianState(val).toLowerCase();
  return !s || NON_CITY_STATE_NAMES.has(s);
}

/**
 * Resolves geographical hierarchy from a 6-digit Indian PIN code.
 * Guaranteed to NEVER return "Unknown" for valid Indian PIN codes.
 */
export function resolvePincodeHierarchy(rawPincode?: string | null): ResolvedLocation {
  const cleanPin = String(rawPincode || "").replace(/\D/g, "").slice(0, 6);
  if (cleanPin.length < 3) {
    return {
      pincode: cleanPin,
      city: "Jaipur",
      district: "Jaipur",
      state: "Rajasthan",
      isRecognized: false,
    };
  }

  const prefix3 = cleanPin.substring(0, 3);
  const match3 = THREE_DIGIT_DISTRICT_MAP[prefix3];
  if (match3) {
    return {
      pincode: cleanPin,
      city: match3.city || match3.district,
      district: match3.district,
      state: match3.state,
      isRecognized: true,
    };
  }

  const prefix2 = cleanPin.substring(0, 2);
  const stateMatch = TWO_DIGIT_STATE_MAP[prefix2];
  if (stateMatch) {
    return {
      pincode: cleanPin,
      city: stateMatch,
      district: stateMatch,
      state: stateMatch,
      isRecognized: true,
    };
  }

  // Fallback default
  return {
    pincode: cleanPin,
    city: "Jaipur",
    district: "Jaipur",
    state: "Rajasthan",
    isRecognized: false,
  };
}

/**
 * Cleanly formats a customer location display string without ever leaking "Unknown".
 * Example output: "Bottuguda, Nalgonda, Telangana (508001)" or "Nalgonda, Telangana (508001)"
 */
export function formatLocationDisplay(options: {
  area?: string | null;
  city?: string | null;
  district?: string | null;
  state?: string | null;
  pincode?: string | null;
}): string {
  const pin = String(options.pincode || "").replace(/\D/g, "");
  const fallback = resolvePincodeHierarchy(pin);

  const cleanVal = (val?: string | null) => {
    if (!val) return "";
    const trimmed = String(val).trim();
    if (trimmed.toLowerCase() === "unknown" || trimmed.toLowerCase() === "undefined" || trimmed.toLowerCase() === "null") {
      return "";
    }
    return trimmed;
  };

  const area = cleanVal(options.area);
  const rawState = normalizeIndianState(cleanVal(options.state));
  const rawCity = normalizeIndianDistrict(cleanVal(options.city), rawState || (fallback.isRecognized ? fallback.state : ""));
  const rawDistrict = normalizeIndianDistrict(cleanVal(options.district), rawState || (fallback.isRecognized ? fallback.state : ""));

  const fbCity = fallback.isRecognized ? fallback.city : "";
  const fbDistrict = fallback.isRecognized ? fallback.district : "";
  const fbState = fallback.isRecognized ? fallback.state : "";

  const nonStateCity = rawCity && !isStateNamePlaceholder(rawCity) ? rawCity : "";
  const nonStateDistrict = rawDistrict && !isStateNamePlaceholder(rawDistrict) ? rawDistrict : "";

  const city = nonStateCity || nonStateDistrict || fbCity || rawCity || rawDistrict;
  const district = nonStateDistrict || (city && city !== fbDistrict ? fbDistrict : "") || rawDistrict;
  const state = rawState || fbState;

  const parts: string[] = [];
  if (area && area !== city && area !== district) {
    parts.push(area);
  }
  if (district && district !== city) {
    parts.push(district);
  }
  if (city) {
    parts.push(city);
  }
  if (state && !parts.includes(state)) {
    parts.push(state);
  }

  const locationText = parts.join(", ");
  if (!locationText) return pin || "";
  return pin ? `${locationText} (${pin})` : locationText;
}

const STATE_ABBREVIATIONS: Record<string, string> = {
  "Andhra Pradesh": "AP",
  "Andaman & Nicobar Islands": "AN",
  "Arunachal Pradesh": "AR",
  "Assam": "AS",
  "Bihar": "BR",
  "Chandigarh": "CH",
  "Chhattisgarh": "CG",
  "Dadra & Nagar Haveli and Daman & Diu": "DN",
  "Delhi": "DL",
  "Goa": "GA",
  "Gujarat": "GJ",
  "Haryana": "HR",
  "Himachal Pradesh": "HP",
  "Jammu & Kashmir": "JK",
  "Jharkhand": "JH",
  "Karnataka": "KA",
  "Kerala": "KL",
  "Ladakh": "LA",
  "Lakshadweep": "LD",
  "Madhya Pradesh": "MP",
  "Maharashtra": "MH",
  "Manipur": "MN",
  "Meghalaya": "ML",
  "Mizoram": "MZ",
  "Nagaland": "NL",
  "North East": "NE",
  "Odisha": "OD",
  "Puducherry": "PY",
  "Punjab": "PB",
  "Rajasthan": "RJ",
  "Sikkim": "SK",
  "Tamil Nadu": "TN",
  "Telangana": "TS",
  "Tripura": "TR",
  "Uttar Pradesh": "UP",
  "Uttarakhand": "UK",
  "West Bengal": "WB",
};

export function getStateAbbreviation(state?: string | null): string {
  const s = normalizeIndianState(state);
  if (!s) return "";
  return STATE_ABBREVIATIONS[s] || s;
}

function cleanLocationField(val?: unknown): string {
  if (typeof val !== "string" && typeof val !== "number") return "";
  const trimmed = String(val).trim();
  const lower = trimmed.toLowerCase();
  if (
    !trimmed ||
    lower === "unknown" ||
    lower === "undefined" ||
    lower === "null" ||
    lower === "none" ||
    lower === "n/a" ||
    lower === "na"
  ) {
    return "";
  }
  return trimmed;
}

export interface ExtractedLeadLocation {
  pincode: string;
  city: string;
  state: string;
  stateAbbr: string;
  area: string;
  fullLabel: string;
  serviceability: "local_hub" | "outstation" | "none";
}

/**
 * Extracts and normalizes location (City, State, PIN Code, Area & Hub Serviceability)
 * from heterogeneous lead + quote document structures without ever returning "Unknown".
 */
export function extractLeadLocation(
  leadData: any,
  quoteData?: any,
  activeHubPincodes?: Set<string>
): ExtractedLeadLocation {
  const pinCandidates = [
    leadData?.address?.pincode,
    leadData?.detected_pincode,
    leadData?.pincode,
    leadData?.wizard_answers?.customer_pincode,
    leadData?.wizard_answers?.q_pincode,
    leadData?.wizard_answers?.pincode,
    leadData?.wizard_answers?.lead_pincode,
    leadData?.billing_details?.pincode,
    quoteData?.address?.pincode,
    quoteData?.detected_pincode,
    quoteData?.pincode,
    quoteData?.wizard_answers?.customer_pincode,
    quoteData?.wizard_answers?.q_pincode,
    quoteData?.wizard_answers?.pincode,
    quoteData?.wizard_answers?.lead_pincode,
    quoteData?.billing_details?.pincode,
  ];

  let pincode = "";
  for (const cand of pinCandidates) {
    const cleaned = cleanLocationField(cand).replace(/\D/g, "");
    if (cleaned.length === 6) {
      pincode = cleaned;
      break;
    }
  }

  const explicitCity =
    cleanLocationField(leadData?.address?.city) ||
    cleanLocationField(leadData?.detected_city) ||
    cleanLocationField(leadData?.city) ||
    cleanLocationField(leadData?.billing_details?.city) ||
    cleanLocationField(leadData?.address?.district) ||
    cleanLocationField(quoteData?.address?.city) ||
    cleanLocationField(quoteData?.detected_city) ||
    cleanLocationField(quoteData?.city) ||
    cleanLocationField(quoteData?.billing_details?.city);

  const explicitState =
    cleanLocationField(leadData?.address?.state) ||
    cleanLocationField(leadData?.state) ||
    cleanLocationField(leadData?.billing_details?.state) ||
    cleanLocationField(quoteData?.address?.state) ||
    cleanLocationField(quoteData?.state) ||
    cleanLocationField(quoteData?.billing_details?.state);

  const staticMeta = pincode ? resolveStaticHierarchy(pincode) : null;
  const resolved = pincode ? resolvePincodeHierarchy(pincode) : null;

  const cleanExplicitCity = normalizeIndianDistrict(explicitCity);
  const resolvedCity = resolved?.isRecognized ? resolved.city : "";
  const city =
    (cleanExplicitCity && !isStateNamePlaceholder(cleanExplicitCity) ? cleanExplicitCity : "") ||
    staticMeta?.district ||
    (resolvedCity && !isStateNamePlaceholder(resolvedCity) ? resolvedCity : "") ||
    resolvedCity ||
    cleanExplicitCity ||
    "";

  const state =
    normalizeIndianState(explicitState) ||
    staticMeta?.state ||
    (resolved?.isRecognized ? resolved.state : "") ||
    "";

  const rawArea =
    cleanLocationField(leadData?.address?.area) ||
    cleanLocationField(leadData?.address?.landmark1) ||
    cleanLocationField(quoteData?.address?.area) ||
    cleanLocationField(quoteData?.address?.landmark1) ||
    cleanLocationField(staticMeta?.name);

  // Avoid repeating the city name as area
  const area = rawArea && rawArea.toLowerCase() !== city.toLowerCase() ? rawArea : "";
  const stateAbbr = getStateAbbreviation(state);

  let serviceability: "local_hub" | "outstation" | "none" = "none";
  if (pincode) {
    const isHubPin =
      Boolean(activeHubPincodes?.has(pincode)) ||
      isPincodeActiveByDefault(pincode) ||
      JAIPUR_PILOT_PINCODES.includes(pincode);
    serviceability = isHubPin ? "local_hub" : "outstation";
  }

  const labelParts = [area, city, state].filter(Boolean);
  const fullLabel =
    labelParts.length > 0
      ? pincode
        ? `${labelParts.join(", ")} (${pincode})`
        : labelParts.join(", ")
      : pincode || "";

  return {
    pincode,
    city,
    state,
    stateAbbr,
    area,
    fullLabel,
    serviceability,
  };
}
